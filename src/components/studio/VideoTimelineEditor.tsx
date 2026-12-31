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

function isVideoFile(file: File): boolean {
  if (file.type.startsWith("video/")) return true;
  return /\.(mp4|webm|mov|m4v|ogg|mkv|3gp)$/i.test(file.name);
}

export function VideoTimelineEditor() {
  const { pushToast } = useToast();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoElMapRef = useRef<Map<string, HTMLVideoElement>>(new Map());
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastTickRef = useRef<number>(0);
  const playheadRef = useRef<number>(0);
  const activeClipIdRef = useRef<string | null>(null);

  const [aspectKey, setAspectKey] = useState<"16:9" | "9:16" | "1:1">("16:9");
  const [clips, setClips] = useState<TimelineVideoClip[]>([]);
  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);
  const [videoVolume, setVideoVolume] = useState(100);
  const [videoMuted, setVideoMuted] = useState(false);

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

  // Unique source URLs so we mount real <video> elements in the DOM (required for reliable frame decoding & audio on mobile/desktop)
  const uniqueSourceUrls = Array.from(new Set(clips.map((c) => c.sourceUrl)));

  useEffect(() => {
    playheadRef.current = playhead;
  }, [playhead]);

  // Keep video volume & mute synced with all mounted video elements
  useEffect(() => {
    videoElMapRef.current.forEach((v) => {
      v.muted = videoMuted;
      v.volume = videoVolume / 100;
    });
  }, [videoMuted, videoVolume, clips]);

  // Cleanup RAF & media on unmount
  useEffect(() => {
    const map = videoElMapRef.current;
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      map.forEach((v) => {
        v.pause();
      });
    };
  }, []);

  const pauseAllVideos = useCallback(() => {
    videoElMapRef.current.forEach((v) => {
      if (!v.paused) v.pause();
    });
    audioElRef.current?.pause();
    activeClipIdRef.current = null;
  }, []);

  const renderFrameAt = useCallback(
    (
      targetCanvas: HTMLCanvasElement,
      t: number,
      targetW: number,
      targetH: number
    ) => {
      if (targetCanvas.width !== targetW) targetCanvas.width = targetW;
      if (targetCanvas.height !== targetH) targetCanvas.height = targetH;
      const ctx = targetCanvas.getContext("2d");
      if (!ctx) return;

      // Backdrop
      ctx.fillStyle = "#141412";
      ctx.fillRect(0, 0, targetW, targetH);

      // Active V1 video clip
      const active = findActiveClipAtTime(clips, t);
      if (active) {
        const v = videoElMapRef.current.get(active.clip.sourceUrl);
        if (v && v.readyState >= 2 && v.videoWidth > 0) {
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

  // Redraw canvas when paused and scrubbing or editing layers/grading
  useEffect(() => {
    if (playing) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const active = findActiveClipAtTime(clips, playhead);
    if (active) {
      const v = videoElMapRef.current.get(active.clip.sourceUrl);
      if (v) {
        if (Math.abs(v.currentTime - active.localTime) > 0.05) {
          const handleSeeked = () => {
            renderFrameAt(canvas, playhead, aspect.width, aspect.height);
            v.removeEventListener("seeked", handleSeeked);
          };
          v.addEventListener("seeked", handleSeeked);
          try {
            v.currentTime = active.localTime;
          } catch {
            // ignore if video metadata is still loading
          }
        }
      }
    }
    renderFrameAt(canvas, playhead, aspect.width, aspect.height);
  }, [aspect.height, aspect.width, clips, playhead, playing, renderFrameAt]);

  // Real playback loop: plays actual <video> elements with sound and draws live frames onto canvas
  useEffect(() => {
    if (!playing) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      pauseAllVideos();
      return;
    }

    lastTickRef.current = performance.now();

    if (audioElRef.current && audioUrl) {
      audioElRef.current.volume = audioVolume / 100;
      audioElRef.current.currentTime = playheadRef.current;
      audioElRef.current.play().catch(() => {});
    }

    const syncActiveVideoForTime = (t: number) => {
      const active = findActiveClipAtTime(clips, t);
      if (!active) {
        if (activeClipIdRef.current) {
          videoElMapRef.current.forEach((v) => {
            if (!v.paused) v.pause();
          });
          activeClipIdRef.current = null;
        }
        return;
      }

      const v = videoElMapRef.current.get(active.clip.sourceUrl);
      if (!v) return;

      if (activeClipIdRef.current !== active.clip.id) {
        // Pause other videos
        videoElMapRef.current.forEach((other, key) => {
          if (key !== active.clip.sourceUrl && !other.paused) {
            other.pause();
          }
        });
        activeClipIdRef.current = active.clip.id;
        v.muted = videoMuted;
        v.volume = videoVolume / 100;
        if (Math.abs(v.currentTime - active.localTime) > 0.12) {
          v.currentTime = active.localTime;
        }
        v.play().catch(() => {});
      } else if (v.paused && !v.ended) {
        v.muted = videoMuted;
        v.volume = videoVolume / 100;
        v.play().catch(() => {});
      }
    };

    syncActiveVideoForTime(playheadRef.current);

    const tick = (now: number) => {
      const delta = Math.min(0.1, (now - lastTickRef.current) / 1000);
      lastTickRef.current = now;

      let nextTime = playheadRef.current + delta;
      const active = findActiveClipAtTime(clips, playheadRef.current);
      if (active) {
        const v = videoElMapRef.current.get(active.clip.sourceUrl);
        if (v && !v.paused && !v.ended && activeClipIdRef.current === active.clip.id) {
          // Lock timeline to actual playing video clock so audio and video stay in exact sync
          const videoTimelinePos =
            active.clip.startTime + (v.currentTime - active.clip.inOffset);
          if (
            Number.isFinite(videoTimelinePos) &&
            videoTimelinePos >= active.clip.startTime - 0.15
          ) {
            nextTime = videoTimelinePos;
          }
        }
      }

      if (nextTime >= totalDuration) {
        playheadRef.current = 0;
        setPlayhead(0);
        setPlaying(false);
        pauseAllVideos();
        return;
      }

      playheadRef.current = nextTime;
      setPlayhead(nextTime);
      syncActiveVideoForTime(nextTime);

      const canvas = canvasRef.current;
      if (canvas) {
        renderFrameAt(canvas, nextTime, aspect.width, aspect.height);
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);

    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [
    aspect.height,
    aspect.width,
    audioUrl,
    audioVolume,
    clips,
    pauseAllVideos,
    playing,
    renderFrameAt,
    totalDuration,
    videoMuted,
    videoVolume,
  ]);

  function handleTogglePlay() {
    if (playing) {
      setPlaying(false);
      pauseAllVideos();
      return;
    }

    const startAt = playheadRef.current >= totalDuration - 0.05 ? 0 : playheadRef.current;
    playheadRef.current = startAt;
    setPlayhead(startAt);

    // Trigger video.play() synchronously inside user click gesture so mobile browsers allow audio
    const active = findActiveClipAtTime(clips, startAt);
    if (active) {
      const v = videoElMapRef.current.get(active.clip.sourceUrl);
      if (v) {
        v.muted = videoMuted;
        v.volume = videoVolume / 100;
        if (Math.abs(v.currentTime - active.localTime) > 0.12) {
          v.currentTime = active.localTime;
        }
        activeClipIdRef.current = active.clip.id;
        v.play().catch(() => {
          pushToast("Tap Play again to start audio playback.", "info");
        });
      }
    }

    if (audioElRef.current && audioUrl) {
      audioElRef.current.volume = audioVolume / 100;
      audioElRef.current.currentTime = startAt;
      audioElRef.current.play().catch(() => {});
    }

    setPlaying(true);
  }

  async function handleAddVideoFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!isVideoFile(file)) {
      pushToast("Choose an MP4, WebM, or MOV video file.", "error");
      return;
    }

    const url = URL.createObjectURL(file);

    // Probe real video duration with a temporary element before mounting on timeline
    const probe = document.createElement("video");
    probe.preload = "metadata";
    probe.playsInline = true;
    probe.muted = true;
    probe.src = url;

    const dur = await new Promise<number>((resolve) => {
      const done = () => {
        const d =
          Number.isFinite(probe.duration) && probe.duration > 0
            ? Number(probe.duration.toFixed(2))
            : 5;
        resolve(Math.max(0.5, d));
      };
      probe.onloadedmetadata = done;
      probe.onerror = () => resolve(5);
      setTimeout(done, 2500);
    });
    probe.removeAttribute("src");
    probe.load();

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

    setClips((prev) => {
      const updated = recalculateClipStarts([...prev, nextClip]);
      const inserted = updated.find((c) => c.id === nextClip.id);
      if (inserted && prev.length === 0) {
        playheadRef.current = 0;
        setPlayhead(0);
      }
      return updated;
    });
    setSelectedClipId(nextClip.id);
    pushToast(`Added "${nextClip.label}" (${formatTimecode(dur)})`, "success");
  }

  /**
   * Generates a real 4.5-second animated WebM video clip locally so users can
   * test splitting, trimming, overlays, and export immediately.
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

  function handleUpdateSelectedClip(patch: {
    inOffset?: number;
    duration?: number;
  }) {
    if (!selectedClipId) return;
    setClips((prev) =>
      recalculateClipStarts(
        prev.map((clip) => {
          if (clip.id !== selectedClipId) return clip;
          const nextIn = Math.max(
            0,
            Math.min(
              patch.inOffset ?? clip.inOffset,
              Math.max(0, clip.sourceDuration - 0.5)
            )
          );
          const maxDur = Math.max(0.5, clip.sourceDuration - nextIn);
          const nextDur = Math.max(
            0.5,
            Math.min(patch.duration ?? clip.duration, maxDur)
          );
          return {
            ...clip,
            inOffset: Number(nextIn.toFixed(2)),
            duration: Number(nextDur.toFixed(2)),
          };
        })
      )
    );
  }

  function handleDeleteSelectedClip() {
    if (!selectedClipId) return;
    setPlaying(false);
    pauseAllVideos();
    setClips((prev) =>
      recalculateClipStarts(prev.filter((c) => c.id !== selectedClipId))
    );
    setSelectedClipId(null);
  }

  function handleAddOverlay(type: "text" | "badge") {
    const id = `ov-${Date.now().toString(36)}`;
    const start = Number(
      Math.min(playhead, Math.max(0, totalDuration - 1)).toFixed(1)
    );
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
    pauseAllVideos();
    setExportingPreset(preset.label);
    setExportProgress(5);

    let audioCtx: AudioContext | null = null;
    const exportVideos = new Map<string, HTMLVideoElement>();
    let exportBgAudio: HTMLAudioElement | null = null;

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

      // Prepare dedicated offscreen video elements + Web Audio mix so exported video keeps full sound
      try {
        audioCtx = new AudioContext();
        const dest = audioCtx.createMediaStreamDestination();

        for (const srcUrl of uniqueSourceUrls) {
          const ev = document.createElement("video");
          ev.src = srcUrl;
          ev.playsInline = true;
          ev.muted = videoMuted;
          ev.volume = videoVolume / 100;
          ev.preload = "auto";
          exportVideos.set(srcUrl, ev);
          try {
            const srcNode = audioCtx.createMediaElementSource(ev);
            const gain = audioCtx.createGain();
            gain.gain.value = videoMuted ? 0 : videoVolume / 100;
            srcNode.connect(gain);
            gain.connect(dest);
          } catch {
            // ignore if audio cannot be routed
          }
        }

        if (audioUrl) {
          exportBgAudio = document.createElement("audio");
          exportBgAudio.src = audioUrl;
          exportBgAudio.preload = "auto";
          try {
            const bgSrc = audioCtx.createMediaElementSource(exportBgAudio);
            const bgGain = audioCtx.createGain();
            bgGain.gain.value = audioVolume / 100;
            bgSrc.connect(bgGain);
            bgGain.connect(dest);
          } catch {
            // ignore
          }
        }

        dest.stream.getAudioTracks().forEach((track) => stream.addTrack(track));
      } catch {
        // Fallback to existing video elements without audio mix
      }

      const mimeCandidates = [
        "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
        "video/mp4",
        "video/webm;codecs=vp9,opus",
        "video/webm;codecs=vp8,opus",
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

      const ctx = exportCanvas.getContext("2d");
      if (!ctx) throw new Error("Canvas context unavailable");

      recorder.start(200);
      if (exportBgAudio) {
        exportBgAudio.currentTime = 0;
        exportBgAudio.play().catch(() => {});
      }

      const exportStart = performance.now();
      const targetMs = totalDuration * 1000;
      let currentExportClipId: string | null = null;

      await new Promise<void>((resolve) => {
        const step = (now: number) => {
          const elapsedSec = (now - exportStart) / 1000;
          const t = Math.min(totalDuration, elapsedSec);

          const active = findActiveClipAtTime(clips, t);
          ctx.fillStyle = "#141412";
          ctx.fillRect(0, 0, width, height);

          if (active) {
            const v =
              exportVideos.get(active.clip.sourceUrl) ??
              videoElMapRef.current.get(active.clip.sourceUrl);
            if (v) {
              if (currentExportClipId !== active.clip.id) {
                exportVideos.forEach((other, k) => {
                  if (k !== active.clip.sourceUrl && !other.paused) other.pause();
                });
                currentExportClipId = active.clip.id;
                v.currentTime = active.localTime;
                v.play().catch(() => {});
              }
              if (v.readyState >= 2 && v.videoWidth > 0) {
                ctx.save();
                ctx.filter = `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%)`;
                const scale = Math.max(width / v.videoWidth, height / v.videoHeight);
                const drawW = v.videoWidth * scale;
                const drawH = v.videoHeight * scale;
                ctx.drawImage(
                  v,
                  (width - drawW) / 2,
                  (height - drawH) / 2,
                  drawW,
                  drawH
                );
                ctx.restore();
              }
            }
          }

          // Render timed overlays on export frame
          const activeOverlays = getActiveOverlaysAtTime(overlays, t);
          const scaleFactor = width / aspect.width;
          for (const ov of activeOverlays) {
            ctx.save();
            const x = (ov.xPct / 100) * width;
            const y = (ov.yPct / 100) * height;
            const fs = Math.round(ov.fontSize * scaleFactor);
            ctx.font = `700 ${fs}px "Space Grotesk", sans-serif`;
            ctx.textBaseline = "top";
            const metrics = ctx.measureText(ov.text);
            const padX = Math.round(20 * scaleFactor);
            const padY = Math.round(12 * scaleFactor);
            const boxW = Math.min(width - x - 16, metrics.width + padX * 2);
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

          setExportProgress(
            Math.min(98, Math.round((t / Math.max(0.1, totalDuration)) * 100))
          );

          if (now - exportStart < targetMs) {
            requestAnimationFrame(step);
          } else {
            exportVideos.forEach((ev) => ev.pause());
            exportBgAudio?.pause();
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
      exportVideos.forEach((ev) => {
        ev.pause();
        ev.removeAttribute("src");
        ev.load();
      });
      if (exportBgAudio) {
        exportBgAudio.pause();
        exportBgAudio.removeAttribute("src");
      }
      if (audioCtx) {
        await audioCtx.close().catch(() => {});
      }
      setExportingPreset(null);
      setExportProgress(0);
    }
  }

  return (
    <div className="space-y-5">
      {/* Mounted DOM media elements so desktop & mobile browsers decode video frames and play original sound */}
      <div
        aria-hidden="true"
        className="fixed w-px h-px opacity-0 pointer-events-none overflow-hidden"
      >
        {uniqueSourceUrls.map((url) => (
          <video
            key={url}
            src={url}
            playsInline
            preload="auto"
            ref={(el) => {
              if (el) {
                el.muted = videoMuted;
                el.volume = videoVolume / 100;
                videoElMapRef.current.set(url, el);
              } else {
                videoElMapRef.current.delete(url);
              }
            }}
            onLoadedData={() => {
              const canvas = canvasRef.current;
              if (canvas && !playing) {
                renderFrameAt(
                  canvas,
                  playheadRef.current,
                  aspect.width,
                  aspect.height
                );
              }
            }}
          />
        ))}
      </div>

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
                  accept="video/*,.mp4,.mov,.webm"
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

          {/* Transport & Sound Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="primary"
                size="sm"
                onClick={handleTogglePlay}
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

            <div className="flex flex-wrap items-center gap-2.5">
              {clips.length > 0 && (
                <div className="flex items-center gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setVideoMuted((m) => !m)}
                  >
                    <WaveformIcon size={14} />
                    <span>{videoMuted ? "Muted" : `${videoVolume}%`}</span>
                  </Button>
                  <input
                    type="range"
                    aria-label="Video sound volume"
                    min={0}
                    max={100}
                    value={videoMuted ? 0 : videoVolume}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      setVideoVolume(v);
                      setVideoMuted(v === 0);
                    }}
                    className="brutal-range w-24"
                  />
                </div>
              )}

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
        </div>

        {/* Right Inspector: Selected Clip, Overlays, Grading, Export */}
        <div className="xl:col-span-4 space-y-5">
          {/* Selected Video Clip Trim Controls */}
          {selectedClip && (
            <div className="brutal-panel p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between pb-2 border-b-2 border-[var(--border-color)]">
                <h2 className="text-sm font-bold truncate">
                  Clip: {selectedClip.label}
                </h2>
                <Badge tone="lime">
                  {formatTimecode(selectedClip.duration)}
                </Badge>
              </div>
              <div className="space-y-2.5">
                <div>
                  <div className="flex justify-between text-xs font-bold mb-1">
                    <span>Trim In Point</span>
                    <span className="tabular-nums-mono">
                      {selectedClip.inOffset.toFixed(1)}s
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(0, selectedClip.sourceDuration - 0.5)}
                    step={0.1}
                    value={selectedClip.inOffset}
                    onChange={(e) =>
                      handleUpdateSelectedClip({
                        inOffset: Number(e.target.value),
                      })
                    }
                    className="brutal-range"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-xs font-bold mb-1">
                    <span>Clip Length</span>
                    <span className="tabular-nums-mono">
                      {selectedClip.duration.toFixed(1)}s
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.5}
                    max={Math.max(
                      0.5,
                      selectedClip.sourceDuration - selectedClip.inOffset
                    )}
                    step={0.1}
                    value={selectedClip.duration}
                    onChange={(e) =>
                      handleUpdateSelectedClip({
                        duration: Number(e.target.value),
                      })
                    }
                    className="brutal-range"
                  />
                </div>
              </div>
            </div>
          )}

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
              {RESOLUTION_PRESETS.filter(
                (p) => p.key === "480p" || p.key === "720p" || p.key === "1080p"
              ).map((preset) => (
                <Button
                  key={preset.key}
                  size="sm"
                  variant={preset.key === "1080p" ? "primary" : "secondary"}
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
            pauseAllVideos();
            const next = Number(e.target.value);
            playheadRef.current = next;
            setPlayhead(next);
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
                      setPlaying(false);
                      pauseAllVideos();
                      setSelectedClipId(clip.id);
                      playheadRef.current = clip.startTime;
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
                  playheadRef.current = ov.startTime;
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
