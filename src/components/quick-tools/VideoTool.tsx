"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  DownloadIcon,
  FilmIcon,
  ImageIcon,
  PauseIcon,
  PlayIcon,
} from "@/components/icons/Icons";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Dropzone } from "@/components/ui/Dropzone";
import { useToast } from "@/components/ui/ToastProvider";
import {
  formatBytes,
  formatTimecode,
  triggerBlobDownload,
} from "@/lib/media/format";
import { recordJob } from "@/services/api";

export function VideoTool() {
  const { pushToast } = useToast();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);

  useEffect(() => {
    return () => {
      if (videoUrl) URL.revokeObjectURL(videoUrl);
    };
  }, [videoUrl]);

  function handleSelectFile(selected: File) {
    const isVideo =
      selected.type.startsWith("video/") ||
      /\.(mp4|webm|mov|m4v|ogg|mkv|3gp)$/i.test(selected.name);
    if (!isVideo) {
      pushToast("Please choose an MP4, WebM, or MOV video file.", "error");
      return;
    }
    setFile(selected);
    setVideoUrl(URL.createObjectURL(selected));
    setDuration(0);
    setCurrentTime(0);
    setTrimStart(0);
    setTrimEnd(0);
    setPlaying(false);
  }

  function togglePlay() {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      if (v.currentTime < trimStart || (trimEnd > 0 && v.currentTime >= trimEnd)) {
        v.currentTime = trimStart;
      }
      v.muted = false;
      v.play()
        .then(() => setPlaying(true))
        .catch(() => {
          pushToast("Could not start playback. Tap the video player directly.", "error");
        });
    } else {
      v.pause();
      setPlaying(false);
    }
  }

  async function handleCaptureFrame() {
    const v = videoRef.current;
    if (!v || !file) return;
    const canvas = document.createElement("canvas");
    canvas.width = v.videoWidth || 1280;
    canvas.height = v.videoHeight || 720;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(v, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/png")
    );
    if (!blob) {
      pushToast("Frame capture failed.", "error");
      return;
    }
    const base = file.name.replace(/\.[^.]+$/, "");
    const stamp = formatTimecode(v.currentTime).replace(/[:.]/g, "-");
    triggerBlobDownload(blob, `${base}-frame-${stamp}.png`);

    await recordJob({
      jobType: "frame_extract",
      title: `Captured PNG frame at ${formatTimecode(v.currentTime)}`,
      engine: "canvas_browser",
      status: "completed",
      progress: 100,
      inputParams: { fileName: file.name, timestamp: v.currentTime },
      outputResult: { width: canvas.width, height: canvas.height, sizeBytes: blob.size },
    });
    pushToast("PNG frame captured and downloaded", "success");
  }

  async function handleExportTrimmedClip() {
    const v = videoRef.current;
    if (!v || !file || trimEnd <= trimStart) return;
    if (typeof MediaRecorder === "undefined") {
      pushToast("MediaRecorder is not supported in this browser.", "error");
      return;
    }

    setExporting(true);
    setExportProgress(5);

    let audioCtx: AudioContext | null = null;
    const exportVideo = document.createElement("video");
    exportVideo.src = videoUrl || "";
    exportVideo.playsInline = true;
    exportVideo.muted = false;
    exportVideo.preload = "auto";

    try {
      await new Promise<void>((resolve, reject) => {
        exportVideo.onloadedmetadata = () => resolve();
        exportVideo.onerror = () => reject(new Error("Could not decode video for export."));
      });

      const canvas = document.createElement("canvas");
      canvas.width = exportVideo.videoWidth || v.videoWidth || 1280;
      canvas.height = exportVideo.videoHeight || v.videoHeight || 720;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas unavailable");

      const stream = canvas.captureStream(30);

      // Attach original audio track so trimmed clip keeps sound
      try {
        audioCtx = new AudioContext();
        const srcNode = audioCtx.createMediaElementSource(exportVideo);
        const destNode = audioCtx.createMediaStreamDestination();
        srcNode.connect(destNode);
        destNode.stream.getAudioTracks().forEach((track) => stream.addTrack(track));
      } catch {
        // Proceed with video-only track if audio routing is unavailable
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

      const recorder = new MediaRecorder(stream, { mimeType });
      const chunks: Blob[] = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };

      const donePromise = new Promise<Blob>((resolve) => {
        recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
      });

      v.pause();
      exportVideo.currentTime = trimStart;
      await new Promise<void>((res) => {
        exportVideo.onseeked = () => res();
      });

      recorder.start(200);
      await exportVideo.play();

      const clipLen = trimEnd - trimStart;
      const drawLoop = () => {
        if (exportVideo.currentTime >= trimEnd || exportVideo.ended) {
          exportVideo.pause();
          if (recorder.state !== "inactive") recorder.stop();
          return;
        }
        ctx.drawImage(exportVideo, 0, 0, canvas.width, canvas.height);
        const pct = Math.min(
          98,
          Math.round(((exportVideo.currentTime - trimStart) / Math.max(0.1, clipLen)) * 100)
        );
        setExportProgress(pct);
        requestAnimationFrame(drawLoop);
      };
      requestAnimationFrame(drawLoop);

      const outputBlob = await donePromise;
      setExportProgress(100);

      const base = file.name.replace(/\.[^.]+$/, "");
      triggerBlobDownload(outputBlob, `${base}-trimmed.${ext}`);

      await recordJob({
        jobType: "video_trim",
        title: `Trimmed ${file.name} (${formatTimecode(trimStart)} - ${formatTimecode(trimEnd)})`,
        engine: "mediarecorder_browser",
        status: "completed",
        progress: 100,
        inputParams: { trimStart, trimEnd },
        outputResult: { sizeBytes: outputBlob.size, format: mimeType },
      });

      pushToast(`Trimmed ${ext.toUpperCase()} clip exported with audio`, "success");
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : "Clip export failed",
        "error"
      );
    } finally {
      exportVideo.pause();
      exportVideo.removeAttribute("src");
      exportVideo.load();
      if (audioCtx) {
        await audioCtx.close().catch(() => {});
      }
      setExporting(false);
      setPlaying(false);
    }
  }

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
      <div className="xl:col-span-8 brutal-panel p-4 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <FilmIcon size={20} />
            <h2 className="text-lg sm:text-xl font-bold">
              Video Trimmer & Frame Extractor
            </h2>
          </div>
          {file && <Badge tone="neutral">{formatBytes(file.size)}</Badge>}
        </div>

        {!videoUrl ? (
          <Dropzone
            accept="video/*"
            title="Drop a video file here or click to browse"
            subtitle="MP4, WebM, MOV — scrub frames, capture crisp PNG stills, and export trimmed clips"
            onFileSelected={handleSelectFile}
          />
        ) : (
          <div className="space-y-4">
            <div className="brutal-well overflow-hidden bg-[#111111]">
              <video
                ref={videoRef}
                src={videoUrl}
                controls
                playsInline
                onPlay={() => setPlaying(true)}
                onPause={() => setPlaying(false)}
                onEnded={() => setPlaying(false)}
                onLoadedMetadata={(e) => {
                  const d = e.currentTarget.duration;
                  setDuration(d);
                  setTrimStart(0);
                  setTrimEnd(Number(d.toFixed(1)));
                }}
                onTimeUpdate={(e) => {
                  const t = e.currentTarget.currentTime;
                  setCurrentTime(t);
                  if (trimEnd > 0 && t >= trimEnd && !exporting) {
                    e.currentTarget.pause();
                    setPlaying(false);
                  }
                }}
                className="w-full max-h-[420px] object-contain"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Button variant="primary" size="sm" onClick={togglePlay}>
                  {playing ? <PauseIcon size={16} /> : <PlayIcon size={16} />}
                  <span>{playing ? "Pause" : "Play Selection"}</span>
                </Button>
                <span className="text-xs font-bold tabular-nums-mono px-2.5 py-1.5 brutal-well">
                  {formatTimecode(currentTime)} / {formatTimecode(duration)}
                </span>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setFile(null);
                  setVideoUrl(null);
                }}
              >
                Replace Video
              </Button>
            </div>
          </div>
        )}
      </div>

      <div className="xl:col-span-4 brutal-panel p-4 sm:p-5 space-y-5">
        <div className="flex items-center justify-between pb-3 border-b-2 border-[var(--border-color)]">
          <h3 className="text-base font-bold">Range & Export</h3>
          <Badge tone="cobalt">
            {formatTimecode(Math.max(0, trimEnd - trimStart))}
          </Badge>
        </div>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs font-bold">
              <label htmlFor="vid-in">In Point</label>
              <span className="tabular-nums-mono">{formatTimecode(trimStart)}</span>
            </div>
            <input
              id="vid-in"
              type="range"
              min={0}
              max={Math.max(0.1, duration)}
              step={0.1}
              value={trimStart}
              disabled={!videoUrl}
              onChange={(e) => {
                const next = Math.min(Number(e.target.value), Math.max(0, trimEnd - 0.5));
                setTrimStart(next);
                if (videoRef.current) videoRef.current.currentTime = next;
              }}
              className="brutal-range"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs font-bold">
              <label htmlFor="vid-out">Out Point</label>
              <span className="tabular-nums-mono">{formatTimecode(trimEnd)}</span>
            </div>
            <input
              id="vid-out"
              type="range"
              min={0}
              max={Math.max(0.1, duration)}
              step={0.1}
              value={trimEnd}
              disabled={!videoUrl}
              onChange={(e) => {
                const next = Math.max(Number(e.target.value), trimStart + 0.5);
                setTrimEnd(Math.min(duration, next));
              }}
              className="brutal-range"
            />
          </div>
        </div>

        {exporting && (
          <div className="brutal-well p-3 space-y-2">
            <div className="flex justify-between text-xs font-bold tabular-nums-mono">
              <span>Capturing Clip...</span>
              <span>{exportProgress}%</span>
            </div>
            <div className="h-3 bg-[var(--bg-surface)] border-2 border-[var(--border-color)]">
              <div
                className="h-full bg-[var(--accent-cobalt)]"
                style={{ width: `${exportProgress}%` }}
              />
            </div>
          </div>
        )}

        <div className="space-y-2.5 pt-2">
          <Button
            variant="secondary"
            size="md"
            fullWidth
            disabled={!videoUrl || exporting}
            onClick={handleCaptureFrame}
          >
            <ImageIcon size={17} />
            <span>Capture PNG Frame</span>
          </Button>
          <Button
            variant="primary"
            size="lg"
            fullWidth
            disabled={!videoUrl || exporting}
            onClick={handleExportTrimmedClip}
          >
            <DownloadIcon size={18} />
            <span>{exporting ? "Exporting Clip..." : "Export Trimmed Video"}</span>
          </Button>
        </div>
      </div>
    </div>
  );
}
