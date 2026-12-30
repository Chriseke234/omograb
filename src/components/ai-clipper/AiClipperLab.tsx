"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  DownloadIcon,
  PauseIcon,
  PlayIcon,
  ScissorsIcon,
  SparkIcon,
} from "@/components/icons/Icons";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Dropzone } from "@/components/ui/Dropzone";
import { useToast } from "@/components/ui/ToastProvider";
import {
  detectAcousticHighlights,
  encodePcmWav,
} from "@/lib/media/audio";
import { formatTimecode, triggerBlobDownload } from "@/lib/media/format";
import type { ClipSegment } from "@/lib/types";
import { analyzeClipsApi, recordJob } from "@/services/api";

export function AiClipperLab() {
  const { pushToast } = useToast();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioBufferRef = useRef<AudioBuffer | null>(null);

  const [file, setFile] = useState<File | null>(null);
  const [mediaUrl, setMediaUrl] = useState<string | null>(null);
  const [isVideo, setIsVideo] = useState(false);
  const [duration, setDuration] = useState(0);
  const [clipLength, setClipLength] = useState(10);
  const [transcriptHint, setTranscriptHint] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [engineLabel, setEngineLabel] = useState<string>("");
  const [engineNote, setEngineNote] = useState<string>("");
  const [segments, setSegments] = useState<ClipSegment[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);

  const activeClip = segments.find((s) => s.id === selectedId) ?? segments[0] ?? null;

  useEffect(() => {
    return () => {
      if (mediaUrl) URL.revokeObjectURL(mediaUrl);
    };
  }, [mediaUrl]);

  async function processMediaForClipping(selected: File) {
    setAnalyzing(true);
    setSegments([]);
    setSelectedId(null);
    setFile(selected);
    const nextUrl = URL.createObjectURL(selected);
    setMediaUrl(nextUrl);
    const videoFile = selected.type.startsWith("video/");
    setIsVideo(videoFile);

    try {
      const arrayBuf = await selected.arrayBuffer();
      const ctx = new AudioContext();
      const decoded = await ctx.decodeAudioData(arrayBuf);
      audioBufferRef.current = decoded;
      setDuration(decoded.duration);
      await ctx.close();

      const peaks = detectAcousticHighlights(
        decoded.getChannelData(0),
        decoded.sampleRate,
        clipLength,
        4
      );

      const apiRes = await analyzeClipsApi({
        fileName: selected.name,
        durationSeconds: decoded.duration,
        transcriptHint: transcriptHint.trim() || undefined,
        acousticPeaks: peaks,
      });

      setSegments(apiRes.segments);
      setSelectedId(apiRes.segments[0]?.id ?? null);
      setEngineLabel(
        apiRes.engine === "gemini_ai"
          ? "Gemini AI Semantic"
          : apiRes.engine === "openai_ai"
            ? "OpenAI Semantic"
            : "Local Acoustic RMS"
      );
      setEngineNote(apiRes.note);

      await recordJob({
        jobType: "ai_clip_analyze",
        title: `Detected ${apiRes.segments.length} highlight clips in ${selected.name}`,
        engine: apiRes.engine,
        status: "completed",
        progress: 100,
        inputParams: { clipLength, durationSeconds: decoded.duration },
        outputResult: { clipCount: apiRes.segments.length },
      });
      pushToast(`Found ${apiRes.segments.length} highlight segments`, "success");
    } catch {
      pushToast(
        "Could not decode audio track for highlight detection. Try MP4, WebM, MP3, or WAV.",
        "error"
      );
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleLoadDemoAudio() {
    const sampleRate = 22050;
    const totalSec = 18;
    const samples = new Float32Array(sampleRate * totalSec);

    // Create 3 distinct high-energy peaks at ~2s, ~8s, and ~14s
    for (let i = 0; i < samples.length; i++) {
      const t = i / sampleRate;
      const p1 = Math.exp(-Math.pow((t - 2.5) / 1.4, 2)) * 0.9;
      const p2 = Math.exp(-Math.pow((t - 9.0) / 1.8, 2)) * 1.0;
      const p3 = Math.exp(-Math.pow((t - 15.0) / 1.3, 2)) * 0.85;
      const amp = 0.08 + p1 + p2 + p3;
      samples[i] =
        Math.sin(2 * Math.PI * (220 + (t % 3) * 55) * t) * Math.min(0.95, amp);
    }

    const wavBuf = encodePcmWav([samples], sampleRate);
    const demoFile = new File([wavBuf], "podcast-keynote-demo.wav", {
      type: "audio/wav",
    });
    await processMediaForClipping(demoFile);
  }

  function updateActiveClip(patch: Partial<ClipSegment>) {
    if (!activeClip) return;
    setSegments((prev) =>
      prev.map((seg) => (seg.id === activeClip.id ? { ...seg, ...patch } : seg))
    );
  }

  function handleExportClipWav() {
    const buf = audioBufferRef.current;
    if (!buf || !activeClip || !file) return;
    const sr = buf.sampleRate;
    const startIdx = Math.floor(activeClip.startSeconds * sr);
    const endIdx = Math.min(buf.length, Math.floor(activeClip.endSeconds * sr));
    const channels: Float32Array[] = [];
    for (let ch = 0; ch < Math.min(2, buf.numberOfChannels); ch++) {
      channels.push(buf.getChannelData(ch).slice(startIdx, endIdx));
    }
    const wav = encodePcmWav(channels, sr);
    const blob = new Blob([wav], { type: "audio/wav" });
    const slug = activeClip.title.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    triggerBlobDownload(blob, `${slug}.wav`);
    pushToast(`Exported ${slug}.wav`, "success");
  }

  function toggleVideoPreview() {
    const v = videoRef.current;
    if (!v || !activeClip) return;
    if (v.paused) {
      v.currentTime = activeClip.startSeconds;
      v.play();
      setPlaying(true);
    } else {
      v.pause();
      setPlaying(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b-2 border-[var(--border-color)]">
        <div className="space-y-1.5">
          <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight">
            AI Clipping Lab
          </h1>
          <p className="text-sm sm:text-base text-[var(--ink-secondary)]">
            Detect peak highlights using real Web Audio RMS analysis, refine with Gemini AI when configured, and preview 9:16 vertical framing.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={handleLoadDemoAudio}>
          <SparkIcon size={15} />
          <span>Run Demo Recording</span>
        </Button>
      </div>

      {/* Input & Configuration Strip */}
      <div className="brutal-panel p-4 sm:p-6 space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
          <div className="lg:col-span-5">
            <label
              htmlFor="clip-context"
              className="block text-xs font-bold mb-1.5"
            >
              Optional Topic / Transcript Notes (used by AI Semantic Engine)
            </label>
            <input
              id="clip-context"
              type="text"
              value={transcriptHint}
              onChange={(e) => setTranscriptHint(e.target.value)}
              placeholder="e.g. Product launch keynote covering speed benchmarks"
              className="w-full min-h-[42px] px-3 bg-[var(--bg-surface)] border-2 border-[var(--border-color)] rounded-[4px] text-sm"
            />
          </div>
          <div className="lg:col-span-4 space-y-1.5">
            <div className="flex justify-between text-xs font-bold">
              <label htmlFor="clip-len">Target Clip Duration</label>
              <span className="tabular-nums-mono">{clipLength}s</span>
            </div>
            <input
              id="clip-len"
              type="range"
              min={4}
              max={45}
              value={clipLength}
              onChange={(e) => setClipLength(Number(e.target.value))}
              className="brutal-range"
            />
          </div>
          <div className="lg:col-span-3 flex items-center justify-end">
            {engineLabel && (
              <Badge tone={engineLabel.includes("Gemini") ? "mint" : "cobalt"}>
                {engineLabel}
              </Badge>
            )}
          </div>
        </div>

        <Dropzone
          compact
          accept="video/*,audio/*"
          title={
            analyzing
              ? "Analyzing audio waveform & scoring peak moments..."
              : file
                ? `Loaded: ${file.name} (${formatTimecode(duration)}) — drop to replace`
                : "Drop a video or audio file to auto-detect viral clips"
          }
          subtitle="MP4, WebM, MP3, WAV — acoustic analysis runs locally in real time"
          onFileSelected={processMediaForClipping}
        />

        {engineNote && (
          <p className="text-xs font-medium text-[var(--ink-secondary)]">
            {engineNote}
          </p>
        )}
      </div>

      {/* Results: Clip List + 9:16 Vertical Reframe Preview */}
      {segments.length > 0 && activeClip && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Detected Clips List */}
          <div className="lg:col-span-7 brutal-panel p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between pb-3 border-b-2 border-[var(--border-color)]">
              <div className="flex items-center gap-2">
                <ScissorsIcon size={18} />
                <h2 className="text-base sm:text-lg font-bold">
                  Detected Highlight Clips ({segments.length})
                </h2>
              </div>
            </div>

            <div className="space-y-2.5">
              {segments.map((seg) => {
                const selected = seg.id === activeClip.id;
                return (
                  <button
                    key={seg.id}
                    type="button"
                    onClick={() => setSelectedId(seg.id)}
                    className={[
                      "w-full text-left p-3.5 border-2 border-[var(--border-color)] rounded-[4px] cursor-pointer transition-[background-color] duration-[120ms]",
                      selected
                        ? "bg-[var(--accent-lime)] shadow-[3px_3px_0_#111111]"
                        : "bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)]",
                    ].join(" ")}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-sm sm:text-base">
                        {seg.title}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <Badge tone="neutral">
                          {formatTimecode(seg.startSeconds)} –{" "}
                          {formatTimecode(seg.endSeconds)}
                        </Badge>
                        <Badge tone="mint">Score {seg.energyScore}</Badge>
                      </div>
                    </div>
                    <p className="mt-1.5 text-xs text-[var(--ink-secondary)] line-clamp-2">
                      {seg.captionText}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 9:16 Vertical Auto-Reframe Preview */}
          <div className="lg:col-span-5 brutal-panel p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b-2 border-[var(--border-color)]">
              <h3 className="text-base font-bold">9:16 Vertical Reframe</h3>
              <Badge tone="cobalt">1080 × 1920</Badge>
            </div>

            <div className="mx-auto w-full max-w-[270px] aspect-[9/16] bg-[#111111] border-2 border-[var(--border-color)] shadow-[4px_4px_0_#111111] relative overflow-hidden flex items-center justify-center">
              {isVideo && mediaUrl ? (
                <video
                  ref={videoRef}
                  src={mediaUrl}
                  playsInline
                  onTimeUpdate={(e) => {
                    if (e.currentTarget.currentTime >= activeClip.endSeconds) {
                      e.currentTarget.pause();
                      setPlaying(false);
                    }
                  }}
                  className="w-full h-full object-cover"
                  style={{
                    objectPosition: `${Math.round(activeClip.focalX * 100)}% 50%`,
                  }}
                />
              ) : (
                <div className="p-5 text-center text-[var(--ink-inverse)] space-y-2">
                  <div className="text-xs font-bold uppercase tracking-wider text-[var(--accent-lime)] tabular-nums-mono">
                    Audio Highlight Card
                  </div>
                  <div className="text-lg font-bold leading-snug">
                    {activeClip.title}
                  </div>
                  <div className="text-xs tabular-nums-mono opacity-80">
                    {formatTimecode(activeClip.startSeconds)} →{" "}
                    {formatTimecode(activeClip.endSeconds)}
                  </div>
                </div>
              )}

              {/* Burned-in Neo-Brutalist Caption Bar */}
              <div className="absolute bottom-6 inset-x-3 bg-[var(--accent-lime)] text-[var(--ink-primary)] border-2 border-[var(--border-color)] shadow-[3px_3px_0_#111111] px-2.5 py-2 text-center text-xs font-black uppercase leading-tight">
                {activeClip.captionText}
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <label
                  htmlFor="caption-edit"
                  className="block text-xs font-bold mb-1"
                >
                  Burned-In Caption Text
                </label>
                <input
                  id="caption-edit"
                  type="text"
                  value={activeClip.captionText}
                  onChange={(e) =>
                    updateActiveClip({ captionText: e.target.value })
                  }
                  className="w-full min-h-[38px] px-3 bg-[var(--bg-surface)] border-2 border-[var(--border-color)] rounded-[4px] text-xs font-semibold"
                />
              </div>

              {isVideo && (
                <div className="space-y-1">
                  <div className="flex justify-between text-xs font-bold">
                    <label htmlFor="focal-x">Horizontal Reframe Focus</label>
                    <span className="tabular-nums-mono">
                      {Math.round(activeClip.focalX * 100)}%
                    </span>
                  </div>
                  <input
                    id="focal-x"
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(activeClip.focalX * 100)}
                    onChange={(e) =>
                      updateActiveClip({ focalX: Number(e.target.value) / 100 })
                    }
                    className="brutal-range"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {isVideo && (
                  <Button
                    variant="secondary"
                    size="sm"
                    fullWidth
                    onClick={toggleVideoPreview}
                  >
                    {playing ? <PauseIcon size={15} /> : <PlayIcon size={15} />}
                    <span>{playing ? "Pause Clip" : "Preview Clip"}</span>
                  </Button>
                )}
                <Button
                  variant="primary"
                  size="sm"
                  fullWidth
                  className={isVideo ? "" : "sm:col-span-2"}
                  onClick={handleExportClipWav}
                >
                  <DownloadIcon size={15} />
                  <span>Export Clip WAV</span>
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
