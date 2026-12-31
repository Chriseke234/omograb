"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  DownloadIcon,
  FilmIcon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
  ScissorsIcon,
  SparkIcon,
  TrashIcon,
  WaveformIcon,
} from "@/components/icons/Icons";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/ToastProvider";
import {
  formatBytes,
  formatTimecode,
  triggerBlobDownload,
} from "@/lib/media/format";
import {
  computeScaledDimensions,
  RESOLUTION_PRESETS,
  type ResolutionPreset,
} from "@/lib/media/video-scaler";
import {
  computeTotalTimelineDuration,
  findActiveClipAtTime,
  getActiveOverlaysAtTime,
  recalculateClipStarts,
  splitClipAtTime,
  type TimedOverlayItem,
  type TimelineVideoClip,
} from "@/lib/studio/timeline";
import { recordJob } from "@/services/api";

const VIDEO_ASPECTS = [
  { key: "16:9", label: "16:9 Wide", width: 1280, height: 720 },
  { key: "9:16", label: "9:16 Vertical", width: 720, height: 1280 },
  { key: "1:1", label: "1:1 Square", width: 1080, height: 1080 },
] as const;

const CLIP_COLORS = ["#C8FF00", "#2554FF", "#FFB800", "#16A34A"];

export function VideoTimelineEditor() {
  const { pushToast } = useToast();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoElMapRef = useRef<Map<string, HTMLVideoElement>>(new Map());
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastTickRef = useRef<number>(0);

  const [aspectKey, setAspectKey] = useState<"16:9" | "9:16" | "1:1">("16:9");
  const [clips, setClips] = useState<TimelineVideoClip[]>([]);
  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);
  const [overlays, setOverlays] = useState<TimedOverlayItem[]>([
    {
      id: "ov-intro",
      type: "badge",
      text: "OMOGRAB STUDIO",
      startTime: 0,
      endTime: 3.5,
      xPct: 6,
      yPct: 8,
      fontSize: 28,
      color: "#111111",
      bgColor: "#C8FF00",
    },
    {
      id: "ov-title",
      type: "text",
      text: "MULTI-TRACK EDIT",
      startTime: 0.8,
      endTime: 5.5,
      xPct: 6,
      yPct: 72,
      fontSize: 64,
      color: "#FFFFFF",
      bgColor: "#111111",
    },
  ]);
  const [selectedOverlayId, setSelectedOverlayId] = useState<string | null>(
    "ov-title"
  );

  // Audio track A1
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioName, setAudioName] = useState<string | null>(null);
  const [audioVolume, setAudioVolume] = useState(80);

  // Grading
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(105);
  const [saturation, setSaturation] = useState(105);

  // Playhead & export state
  const [playhead, setPlayhead] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [exportingPreset, setExportingPreset] = useState<string | null>(null);
  const [exportProgress, setExportProgress] = useState(0);
  const [generatingDemo, setGeneratingDemo] = useState(false);

  const aspect =
    VIDEO_ASPECTS.find((a) => a.key === aspectKey) ?? VIDEO_ASPECTS[0];
  const totalDuration = Math.max(
    computeTotalTimelineDuration(clips, overlays),
    clips.length > 0 ? 0.5 : 6
  );

  const selectedClip = clips.find((c) => c.id === selectedClipId) ?? null;
  const selectedOverlay =
    overlays.find((o) => o.id === selectedOverlayId) ?? null;

  // Cleanup blob URLs & RAF on unmount
  useEffect(() => {
    const map = videoElMapRef.current;
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      map.forEach((v) => {
        v.pause();
        v.removeAttribute("src");
      });
      map.clear();
    };
  }, []);

  function getOrCreateVideoElement(url: string): HTMLVideoElement {
    const existing = videoElMapRef.current.get(url);
    if (existing) return existing;
    const v = document.createElement("video");
    v.src = url;
    v.muted = true;
    v.playsInline = true;
    v.preload = "auto";
    videoElMapRef.current.set(url, v);
    return v;
  }

  const renderFrameAt = useCallback(
    (
      targetCanvas: HTMLCanvasElement,
      t: number,
      targetW: number,
      targetH: number
    ) => {
      targetCanvas.width = targetW;
      targetCanvas.height = targetH;
      const ctx = targetCanvas.getContext("2d");
      if (!ctx) return;

      // Backdrop
      ctx.fillStyle = "#141412";
      ctx.fillRect(0, 0, targetW, targetH);

      // Active V1 video clip
      const active = findActiveClipAtTime(clips, t);
      if (active) {
        const v = getOrCreateVideoElement(active.clip.sourceUrl);
        if (v.readyState >= 2 && v.videoWidth > 0) {
          ctx.save();
          ctx.filter = `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%)`;
          const scale = Math.max(
            targetW / v.videoWidth,
            targetH / v.videoHeight
          );
          const drawW = v.videoWidth * scale;
          const drawH = v.videoHeight * scale;
          ctx.drawImage(
            v,
            (targetW - drawW) / 2,
            (targetH - drawH) / 2,
            drawW,
            drawH
          );
          ctx.restore();
        }
      } else {
        // Empty stage grid
        ctx.strokeStyle = "#2b2a26";
        ctx.lineWidth = 2;
        for (let x = 0; x < targetW; x += 80) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, targetH);
          ctx.stroke();
        }
        ctx.fillStyle = "#ECE8DC";
        ctx.font = `700 ${Math.round(targetW * 0.028)}px "Space Grotesk", sans-serif`;
        ctx.textAlign = "center";
        ctx.fillText(
          "Add a video clip or load the demo clip below",
          targetW / 2,
          targetH / 2
        );
        ctx.textAlign = "left";
      }

      // Active T1 timed overlays
      const activeOverlays = getActiveOverlaysAtTime(overlays, t);
      const scaleFactor = targetW / aspect.width;

      for (const ov of activeOverlays) {
        ctx.save();
        const x = (ov.xPct / 100) * targetW;
        const y = (ov.yPct / 100) * targetH;
        const fs = Math.round(ov.fontSize * scaleFactor);
        ctx.font = `700 ${fs}px "Space Grotesk", sans-serif`;
        ctx.textBaseline = "top";
        const metrics = ctx.measureText(ov.text);
        const padX = Math.round(20 * scaleFactor);
        const padY = Math.round(12 * scaleFactor);
        const boxW = Math.min(targetW - x - 16, metrics.width + padX * 2);
        const boxH = fs + padY * 2;
        const shadowOff = Math.max(4, Math.round(6 * scaleFactor));

        ctx.fillStyle = "#111111";
        ctx.fillRect(x + shadowOff, y + shadowOff, boxW, boxH);
        ctx.fillStyle = ov.bgColor;
        ctx.fillRect(x, y, boxW, boxH);
        ctx.lineWidth = Math.max(2, Math.round(3 * scaleFactor));
        ctx.strokeStyle = ov.type === "text" ? "#C8FF00" : "#111111";
        ctx.strokeRect(x, y, boxW, boxH);

        ctx.fillStyle = ov.color;
        ctx.fillText(ov.text, x + padX, y + padY);
        ctx.restore();
      }
    },
    [aspect.width, brightness, clips, contrast, overlays, saturation]
  );

  // Sync video elements and redraw canvas whenever playhead or layers change
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const active = findActiveClipAtTime(clips, playhead);
    if (active) {
      const v = getOrCreateVideoElement(active.clip.sourceUrl);
      if (Math.abs(v.currentTime - active.localTime) > 0.08) {
        v.currentTime = active.localTime;
        v.onseeked = () =>
          renderFrameAt(canvas, playhead, aspect.width, aspect.height);
      }
    }
    renderFrameAt(canvas, playhead, aspect.width, aspect.height);
  }, [aspect.height, aspect.width, clips, playhead, renderFrameAt]);

  // Playback loop
  useEffect(() => {
    if (!playing) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      audioElRef.current?.pause();
      return;
    }

    lastTickRef.current = performance.now();
    if (audioElRef.current && audioUrl) {
      audioElRef.current.volume = audioVolume / 100;
      audioElRef.current.currentTime = playhead;
      audioElRef.current.play().catch(() => {});
    }

    const tick = (now: number) => {
      const delta = (now - lastTickRef.current) / 1000;
      lastTickRef.current = now;
      setPlayhead((prev) => {
        const next = prev + delta;
        if (next >= totalDuration) {
          setPlaying(false);
          return 0;
        }
        return next;
      });
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);

    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [audioUrl, audioVolume, playing, totalDuration]);

  async function handleAddVideoFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("video/")) {
      pushToast("Choose an MP4 or WebM video file.", "error");
      return;
    }

    const url = URL.createObjectURL(file);
    const v = getOrCreateVideoElement(url);

    await new Promise<void>((resolve) => {
      v.onloadedmetadata = () => resolve();
      v.onerror = () => resolve();
    });

    const dur = Math.max(1, Number((v.duration || 5).toFixed(2)));
    const nextClip: TimelineVideoClip = {
      id: `clip-${Date.now().toString(36)}`,
      label: file.name.replace(/\.[^.]+$/, "").slice(0, 22),
      sourceUrl: url,
      sourceDuration: dur,
      inOffset: 0,
      duration: dur,
      startTime: 0,
      accentColor: CLIP_COLORS[clips.length % CLIP_COLORS.length],
    };

    setClips((prev) => recalculateClipStarts([...prev, nextClip]));
    setSelectedClipId(nextClip.id);
    pushToast(`Added "${nextClip.label}" (${formatTimecode(dur)})`, "success");
  }

  /**
   * Generates a real 5-second animated WebM video clip locally so users can
   * test splitting, trimming, overlays, and 180p–4K export immediately.
   */
  async function handleGenerateDemoClip() {
    if (typeof MediaRecorder === "undefined") {
      pushToast("MediaRecorder is unavailable in this browser.", "error");
      return;
    }
    setGeneratingDemo(true);
    try {
      const off = document.createElement("canvas");
      off.width = 960;
      off.height = 540;
      const ctx = off.getContext("2d");
      if (!ctx) throw new Error("Canvas unavailable");

      const stream = off.captureStream(30);
      const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
        ? "video/webm;codecs=vp9"
        : "video/webm";
      const rec = new MediaRecorder(stream, { mimeType });
      const chunks: Blob[] = [];
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };

      const done = new Promise<Blob>((resolve) => {
        rec.onstop = () => resolve(new Blob(chunks, { type: "video/webm" }));
      });

      rec.start();
      const startMs = performance.now();
      const durationMs = 4500;

      await new Promise<void>((resolve) => {
        const step = (now: number) => {
          const elapsed = now - startMs;
          const pct = Math.min(1, elapsed / durationMs);

          ctx.fillStyle = "#111111";
          ctx.fillRect(0, 0, off.width, off.height);

          // Animated neo-brutalist broadcast bars
          for (let i = 0; i < 6; i++) {
            const x = ((i * 180 + elapsed * 0.14) % (off.width + 180)) - 140;
            ctx.fillStyle = i % 2 === 0 ? "#2554FF" : "#C8FF00";
            ctx.fillRect(x, 60 + (i % 3) * 140, 120, 90);
            ctx.strokeStyle = "#F7F5EE";
            ctx.lineWidth = 4;
            ctx.strokeRect(x, 60 + (i % 3) * 140, 120, 90);
          }

          ctx.fillStyle = "#F7F5EE";
          ctx.font = `700 42px "Space Grotesk", sans-serif`;
          ctx.fillText(`SCENE ${(pct * 4.5).toFixed(1)}s`, 48, 480);

          if (elapsed < durationMs) {
            requestAnimationFrame(step);
          } else {
            rec.stop();
            resolve();
          }
        };
        requestAnimationFrame(step);
      });

      const blob = await done;
      const url = URL.createObjectURL(blob);
      const v = getOrCreateVideoElement(url);
      await new Promise<void>((r) => {
        v.onloadedmetadata = () => r();
        setTimeout(r, 400);
      });

      const nextClip: TimelineVideoClip = {
        id: `demo-${Date.now().toString(36)}`,
        label: `Demo Clip ${clips.length + 1}`,
        sourceUrl: url,
        sourceDuration: 4.5,
        inOffset: 0,
        duration: 4.5,
        startTime: 0,
        accentColor: CLIP_COLORS[clips.length % CLIP_COLORS.length],
      };

      setClips((prev) => recalculateClipStarts([...prev, nextClip]));
      setSelectedClipId(nextClip.id);
      pushToast("Added 4.5s demo video clip to V1 track", "success");
    } catch {
      pushToast("Could not generate demo clip.", "error");
    } finally {
      setGeneratingDemo(false);
    }
  }

  function handleSplitSelectedClip() {
    const active = findActiveClipAtTime(clips, playhead);
    const targetId = active?.clip.id ?? selectedClipId;
    if (!targetId) {
      pushToast("Select or scrub onto a video clip first.", "info");
      return;
    }
    const next = splitClipAtTime(clips, targetId, playhead);
    if (next.length === clips.length) {
      pushToast("Move the playhead inside the clip to split it.", "info");
      return;
    }
    setClips(next);
    pushToast(`Split clip at ${formatTimecode(playhead)}`, "success");
  }

  function handleDeleteSelectedClip() {
    if (!selectedClipId) return;
    setClips((prev) =>
      recalculateClipStarts(prev.filter((c) => c.id !== selectedClipId))
    );
    setSelectedClipId(null);
  }

  function handleAddOverlay(type: "text" | "badge") {
    const id = `ov-${Date.now().toString(36)}`;
    const start = Number(Math.min(playhead, Math.max(0, totalDuration - 1)).toFixed(1));
    const end = Number(Math.min(totalDuration, start + 3).toFixed(1));
    const item: TimedOverlayItem =
      type === "text"
        ? {
            id,
            type: "text",
            text: "NEW TITLE",
            startTime: start,
            endTime: Math.max(start + 0.5, end),
            xPct: 8,
            yPct: 70,
            fontSize: 58,
            color: "#FFFFFF",
            bgColor: "#111111",
          }
        : {
            id,
            type: "badge",
            text: "HIGHLIGHT",
            startTime: start,
            endTime: Math.max(start + 0.5, end),
            xPct: 8,
            yPct: 12,
            fontSize: 26,
            color: "#111111",
            bgColor: "#FFB800",
          };

    setOverlays((prev) => [...prev, item]);
    setSelectedOverlayId(id);
  }

  function updateOverlay(patch: Partial<TimedOverlayItem>) {
    if (!selectedOverlayId) return;
    setOverlays((prev) =>
      prev.map((o) => (o.id === selectedOverlayId ? { ...o, ...patch } : o))
    );
  }

  function handleAudioUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    setAudioUrl(URL.createObjectURL(file));
    setAudioName(file.name);
    pushToast(`Added audio track "${file.name}"`, "success");
  }

  async function handleExportTimeline(preset: ResolutionPreset) {
    if (clips.length === 0) {
      pushToast("Add at least one video clip before exporting.", "error");
      return;
    }
    if (typeof MediaRecorder === "undefined") {
      pushToast("Video export is not supported in this browser.", "error");
      return;
    }

    setPlaying(false);
    setExportingPreset(preset.label);
    setExportProgress(5);

    try {
      const { width, height } = computeScaledDimensions(
        aspect.width,
        aspect.height,
        preset.shortSide
      );
      const exportCanvas = document.createElement("canvas");
      exportCanvas.width = width;
      exportCanvas.height = height;

      const stream = exportCanvas.captureStream(30);
      const mimeCandidates = [
        "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
        "video/mp4",
        "video/webm;codecs=vp9,opus",
        "video/webm",
      ];
      const mimeType =
        mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) ||
        "video/webm";
      const ext = mimeType.includes("mp4") ? "mp4" : "webm";

      const recorder = new MediaRecorder(stream, {
        mimeType,
        videoBitsPerSecond: preset.videoBitsPerSecond,
      });
      const chunks: Blob[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      const finished = new Promise<Blob>((resolve) => {
        recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
      });

      recorder.start(200);
      const exportStart = performance.now();
      const targetMs = totalDuration * 1000;

      await new Promise<void>((resolve) => {
        const step = (now: number) => {
          const elapsedSec = (now - exportStart) / 1000;
          const t = Math.min(totalDuration, elapsedSec);

          const active = findActiveClipAtTime(clips, t);
          if (active) {
            const v = getOrCreateVideoElement(active.clip.sourceUrl);
            if (Math.abs(v.currentTime - active.localTime) > 0.12) {
              v.currentTime = active.localTime;
            }
          }

          renderFrameAt(exportCanvas, t, width, height);
          setExportProgress(
            Math.min(98, Math.round((t / Math.max(0.1, totalDuration)) * 100))
          );

          if (now - exportStart < targetMs) {
            requestAnimationFrame(step);
          } else {
            recorder.stop();
            resolve();
          }
        };
        requestAnimationFrame(step);
      });

      const blob = await finished;
      setExportProgress(100);
      triggerBlobDownload(blob, `omograb-studio-${preset.key}.${ext}`);

      await recordJob({
        jobType: "studio_render",
        title: `Rendered ${preset.label} timeline (${width}×${height})`,
        engine: "studio_timeline",
        status: "completed",
        progress: 100,
        inputParams: {
          resolution: preset.label,
          clipCount: clips.length,
          overlayCount: overlays.length,
        },
        outputResult: { sizeBytes: blob.size, format: ext },
      });

      pushToast(
        `Exported ${preset.label} video (${width}×${height}, ${formatBytes(blob.size)})`,
        "success"
      );
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : "Timeline export failed",
        "error"
      );
    } finally {
      setExportingPreset(null);
      setExportProgress(0);
    }
  }

  return (
    <div className="space-y-5">
      {audioUrl && <audio ref={audioElRef} src={audioUrl} className="hidden" />}

      {/* Preview Stage + Right Inspector */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Stage */}
        <div className="xl:col-span-8 brutal-panel p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {VIDEO_ASPECTS.map((a) => (
                <button
                  key={a.key}
                  type="button"
                  onClick={() => setAspectKey(a.key)}
                  className={[
                    "px-2.5 py-1.5 text-xs font-bold border-2 border-[var(--border-color)] rounded-[3px] cursor-pointer tabular-nums-mono",
                    aspectKey === a.key
                      ? "bg-[var(--accent-lime)]"
                      : "bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)]",
                  ].join(" ")}
                >
                  {a.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={generatingDemo}
                onClick={handleGenerateDemoClip}
              >
                <SparkIcon size={14} />
                <span>{generatingDemo ? "Creating..." : "Load Demo Clip"}</span>
              </Button>
              <label className="brutal-btn bg-[var(--accent-lime)] text-[var(--ink-primary)] text-xs min-h-[36px] px-3 py-1.5 cursor-pointer">
                <FilmIcon size={14} />
                <span>Add Video</span>
                <input
                  type="file"
                  accept="video/*"
                  className="sr-only"
                  onChange={handleAddVideoFile}
                />
              </label>
            </div>
          </div>

          <div className="brutal-well p-3 flex items-center justify-center bg-[#111111] overflow-hidden">
            <canvas
              ref={canvasRef}
              className="max-w-full max-h-[420px] w-auto h-auto border-2 border-[var(--border-color)] block"
            />
          </div>

          {/* Transport Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Button
                variant="primary"
                size="sm"
                onClick={() => setPlaying((p) => !p)}
              >
                {playing ? <PauseIcon size={15} /> : <PlayIcon size={15} />}
                <span>{playing ? "Pause" : "Play"}</span>
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={clips.length === 0}
                onClick={handleSplitSelectedClip}
              >
                <ScissorsIcon size={15} />
                <span>Split</span>
              </Button>
              <span className="px-2.5 py-1.5 brutal-well text-xs font-bold tabular-nums-mono">
                {formatTimecode(playhead)} / {formatTimecode(totalDuration)}
              </span>
            </div>

            {selectedClip && (
              <Button
                variant="danger"
                size="sm"
                onClick={handleDeleteSelectedClip}
              >
                <TrashIcon size={14} />
                <span>Remove Clip</span>
              </Button>
            )}
          </div>
        </div>

        {/* Right Inspector: Overlays, Grading, Export */}
        <div className="xl:col-span-4 space-y-5">
          {/* Timed Overlay Controls */}
          <div className="brutal-panel p-4 sm:p-5 space-y-3.5">
            <div className="flex items-center justify-between pb-2.5 border-b-2 border-[var(--border-color)]">
              <h2 className="text-sm font-bold">Timed Overlays (T1)</h2>
              <div className="flex gap-1.5">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => handleAddOverlay("text")}
                >
                  <PlusIcon size={13} /> Title
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => handleAddOverlay("badge")}
                >
                  <PlusIcon size={13} /> Tag
                </Button>
              </div>
            </div>

            {selectedOverlay && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <Badge tone="lime">{selectedOverlay.type.toUpperCase()}</Badge>
                  <button
                    type="button"
                    aria-label="Delete overlay"
                    onClick={() => {
                      setOverlays((prev) =>
                        prev.filter((o) => o.id !== selectedOverlay.id)
                      );
                      setSelectedOverlayId(null);
                    }}
                    className="p-1 border-2 border-[var(--border-color)] bg-[var(--accent-vermilion-tint)] text-[#a81810] cursor-pointer"
                  >
                    <TrashIcon size={14} />
                  </button>
                </div>

                <input
                  type="text"
                  aria-label="Overlay text"
                  value={selectedOverlay.text}
                  onChange={(e) => updateOverlay({ text: e.target.value })}
                  className="w-full min-h-[38px] px-2.5 bg-[var(--bg-surface)] border-2 border-[var(--border-color)] rounded-[4px] text-xs font-bold"
                />

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <div className="flex justify-between text-xs font-bold mb-1">
                      <span>Start</span>
                      <span className="tabular-nums-mono">
                        {selectedOverlay.startTime.toFixed(1)}s
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={Math.max(0.5, totalDuration - 0.5)}
                      step={0.1}
                      value={selectedOverlay.startTime}
                      onChange={(e) =>
                        updateOverlay({
                          startTime: Math.min(
                            Number(e.target.value),
                            selectedOverlay.endTime - 0.3
                          ),
                        })
                      }
                      className="brutal-range"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-xs font-bold mb-1">
                      <span>End</span>
                      <span className="tabular-nums-mono">
                        {selectedOverlay.endTime.toFixed(1)}s
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.3}
                      max={Math.max(1, totalDuration)}
                      step={0.1}
                      value={selectedOverlay.endTime}
                      onChange={(e) =>
                        updateOverlay({
                          endTime: Math.max(
                            Number(e.target.value),
                            selectedOverlay.startTime + 0.3
                          ),
                        })
                      }
                      className="brutal-range"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <div className="flex justify-between text-xs font-bold mb-1">
                      <span>X Pos</span>
                      <span className="tabular-nums-mono">
                        {selectedOverlay.xPct}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={85}
                      value={selectedOverlay.xPct}
                      onChange={(e) =>
                        updateOverlay({ xPct: Number(e.target.value) })
                      }
                      className="brutal-range"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-xs font-bold mb-1">
                      <span>Y Pos</span>
                      <span className="tabular-nums-mono">
                        {selectedOverlay.yPct}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={88}
                      value={selectedOverlay.yPct}
                      onChange={(e) =>
                        updateOverlay({ yPct: Number(e.target.value) })
                      }
                      className="brutal-range"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Color Grading */}
          <div className="brutal-panel p-4 sm:p-5 space-y-2.5">
            <h3 className="text-sm font-bold pb-2 border-b-2 border-[var(--border-color)]">
              Color Grading
            </h3>
            <div>
              <div className="flex justify-between text-xs font-bold">
                <span>Brightness</span>
                <span className="tabular-nums-mono">{brightness}%</span>
              </div>
              <input
                type="range"
                min={50}
                max={150}
                value={brightness}
                onChange={(e) => setBrightness(Number(e.target.value))}
                className="brutal-range"
              />
            </div>
            <div>
              <div className="flex justify-between text-xs font-bold">
                <span>Contrast</span>
                <span className="tabular-nums-mono">{contrast}%</span>
              </div>
              <input
                type="range"
                min={50}
                max={160}
                value={contrast}
                onChange={(e) => setContrast(Number(e.target.value))}
                className="brutal-range"
              />
            </div>
            <div>
              <div className="flex justify-between text-xs font-bold">
                <span>Saturation</span>
                <span className="tabular-nums-mono">{saturation}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={180}
                value={saturation}
                onChange={(e) => setSaturation(Number(e.target.value))}
                className="brutal-range"
              />
            </div>
          </div>

          {/* Multi-Resolution Video Export */}
          <div className="brutal-panel p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between pb-2 border-b-2 border-[var(--border-color)]">
              <h3 className="text-sm font-bold">Export Video Resolution</h3>
              <DownloadIcon size={16} />
            </div>

            <div className="grid grid-cols-3 gap-2">
              {RESOLUTION_PRESETS.map((preset) => (
                <Button
                  key={preset.key}
                  size="sm"
                  variant={
                    preset.key === "1080p" || preset.key === "4k"
                      ? "primary"
                      : "secondary"
                  }
                  disabled={Boolean(exportingPreset) || clips.length === 0}
                  onClick={() => handleExportTimeline(preset)}
                  className="tabular-nums-mono"
                >
                  {preset.label}
                </Button>
              ))}
            </div>

            {exportingPreset && (
              <div className="brutal-well p-3 space-y-1.5">
                <div className="flex justify-between text-xs font-bold tabular-nums-mono">
                  <span>Rendering {exportingPreset}...</span>
                  <span>{exportProgress}%</span>
                </div>
                <div className="h-2.5 bg-[var(--bg-surface)] border border-[var(--border-color)]">
                  <div
                    className="h-full bg-[var(--accent-cobalt)]"
                    style={{ width: `${exportProgress}%` }}
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Multi-Track Timeline Dock (V1 + T1 + A1) */}
      <div className="brutal-panel p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold uppercase tracking-wide text-[var(--ink-secondary)]">
            Timeline Playhead
          </span>
          <span className="text-xs font-bold tabular-nums-mono">
            {formatTimecode(playhead)} / {formatTimecode(totalDuration)}
          </span>
        </div>

        <input
          type="range"
          aria-label="Timeline playhead"
          min={0}
          max={Math.max(0.5, totalDuration)}
          step={0.05}
          value={playhead}
          onChange={(e) => {
            setPlaying(false);
            setPlayhead(Number(e.target.value));
          }}
          className="brutal-range"
        />

        {/* Track V1 — Video Clips */}
        <div className="space-y-1.5">
          <div className="text-xs font-bold tabular-nums-mono text-[var(--ink-secondary)]">
            V1 · VIDEO TRACK ({clips.length})
          </div>
          <div className="brutal-well p-2 min-h-[56px] flex items-center gap-1.5 overflow-x-auto">
            {clips.length === 0 ? (
              <span className="text-xs font-semibold text-[var(--ink-secondary)] px-2">
                No video clips yet — click Add Video or Load Demo Clip.
              </span>
            ) : (
              clips.map((clip) => {
                const widthPct = Math.max(
                  14,
                  (clip.duration / Math.max(0.5, totalDuration)) * 100
                );
                const selected = clip.id === selectedClipId;
                return (
                  <button
                    key={clip.id}
                    type="button"
                    onClick={() => {
                      setSelectedClipId(clip.id);
                      setPlayhead(clip.startTime);
                    }}
                    style={{
                      width: `${widthPct}%`,
                      backgroundColor: selected
                        ? "var(--accent-lime)"
                        : "var(--bg-surface)",
                    }}
                    className="shrink-0 min-w-[96px] px-2.5 py-2 border-2 border-[var(--border-color)] rounded-[3px] text-left cursor-pointer"
                  >
                    <div className="text-xs font-bold truncate">{clip.label}</div>
                    <div className="text-[11px] tabular-nums-mono text-[var(--ink-secondary)]">
                      {formatTimecode(clip.duration)}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Track T1 — Timed Text & Badges */}
        <div className="space-y-1.5">
          <div className="text-xs font-bold tabular-nums-mono text-[var(--ink-secondary)]">
            T1 · TEXT & OVERLAYS ({overlays.length})
          </div>
          <div className="brutal-well p-2 min-h-[48px] flex flex-wrap items-center gap-1.5">
            {overlays.map((ov) => (
              <button
                key={ov.id}
                type="button"
                onClick={() => {
                  setSelectedOverlayId(ov.id);
                  setPlayhead(ov.startTime);
                }}
                className={[
                  "px-2.5 py-1.5 border-2 border-[var(--border-color)] rounded-[3px] text-xs font-bold cursor-pointer tabular-nums-mono",
                  selectedOverlayId === ov.id
                    ? "bg-[var(--accent-cobalt)] text-white"
                    : "bg-[var(--bg-surface)] text-[var(--ink-primary)]",
                ].join(" ")}
              >
                {ov.text} ({ov.startTime.toFixed(1)}s–{ov.endTime.toFixed(1)}s)
              </button>
            ))}
          </div>
        </div>

        {/* Track A1 — Audio Track */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t-2 border-[var(--border-color)]">
          <div className="flex items-center gap-2.5">
            <WaveformIcon size={17} />
            <span className="text-xs font-bold tabular-nums-mono">
              A1 · {audioName ? audioName : "No background audio"}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {audioUrl && (
              <div className="flex items-center gap-2 w-36">
                <span className="text-xs font-bold tabular-nums-mono">
                  {audioVolume}%
                </span>
                <input
                  type="range"
                  aria-label="Audio volume"
                  min={0}
                  max={100}
                  value={audioVolume}
                  onChange={(e) => setAudioVolume(Number(e.target.value))}
                  className="brutal-range"
                />
              </div>
            )}
            <label className="brutal-btn bg-[var(--bg-surface)] text-xs min-h-[34px] px-3 py-1 cursor-pointer">
              <span>{audioUrl ? "Replace Audio" : "Add Audio Track"}</span>
              <input
                type="file"
                accept="audio/*"
                className="sr-only"
                onChange={handleAudioUpload}
              />
            </label>
          </div>
        </div>
      </div>
    </div>
  );
}
