"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  DownloadIcon,
  PauseIcon,
  PlayIcon,
  SparkIcon,
  WaveformIcon,
} from "@/components/icons/Icons";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Dropzone } from "@/components/ui/Dropzone";
import { useToast } from "@/components/ui/ToastProvider";
import { computeWaveformPeaks, encodePcmWav } from "@/lib/media/audio";
import {
  formatBytes,
  formatTimecode,
  triggerBlobDownload,
} from "@/lib/media/format";
import { recordJob } from "@/services/api";

export function AudioTool() {
  const { pushToast } = useToast();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const sourceNodeRef = useRef<AudioBufferSourceNode | null>(null);

  const [fileName, setFileName] = useState<string | null>(null);
  const [audioBuffer, setAudioBuffer] = useState<AudioBuffer | null>(null);
  const [peaks, setPeaks] = useState<number[]>([]);
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [decoding, setDecoding] = useState(false);

  useEffect(() => {
    return () => {
      sourceNodeRef.current?.stop();
      audioCtxRef.current?.close();
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || peaks.length === 0 || !audioBuffer) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    ctx.fillStyle = "#ECE8DC";
    ctx.fillRect(0, 0, w, h);

    const startRatio = trimStart / Math.max(0.01, audioBuffer.duration);
    const endRatio = trimEnd / Math.max(0.01, audioBuffer.duration);

    // Highlight active trim window
    ctx.fillStyle = "#C8FF00";
    ctx.fillRect(startRatio * w, 0, (endRatio - startRatio) * w, h);

    const barWidth = w / peaks.length;
    peaks.forEach((p, idx) => {
      const barH = Math.max(4, p * (h - 20));
      const x = idx * barWidth;
      const y = (h - barH) / 2;
      const ratio = idx / peaks.length;
      ctx.fillStyle =
        ratio >= startRatio && ratio <= endRatio ? "#111111" : "#7D786E";
      ctx.fillRect(x + 1, y, Math.max(2, barWidth - 2), barH);
    });
  }, [peaks, trimStart, trimEnd, audioBuffer]);

  function getAudioCtx(): AudioContext {
    if (!audioCtxRef.current) {
      audioCtxRef.current = new AudioContext();
    }
    return audioCtxRef.current;
  }

  async function handleFileSelected(file: File) {
    setDecoding(true);
    stopPlayback();
    try {
      const arrayBuffer = await file.arrayBuffer();
      const ctx = getAudioCtx();
      const decoded = await ctx.decodeAudioData(arrayBuffer);
      setAudioBuffer(decoded);
      setFileName(file.name);
      setPeaks(computeWaveformPeaks(decoded.getChannelData(0), 110));
      setTrimStart(0);
      setTrimEnd(Number(decoded.duration.toFixed(1)));
      pushToast(`Decoded audio track (${formatTimecode(decoded.duration)})`, "success");
    } catch {
      pushToast(
        "Unable to decode audio from this file. Try MP3, WAV, OGG, or MP4.",
        "error"
      );
    } finally {
      setDecoding(false);
    }
  }

  function handleGenerateTestTrack() {
    stopPlayback();
    const ctx = getAudioCtx();
    const sampleRate = ctx.sampleRate;
    const durationSec = 6;
    const totalSamples = sampleRate * durationSec;
    const buffer = ctx.createBuffer(1, totalSamples, sampleRate);
    const data = buffer.getChannelData(0);

    const freqs = [220, 277.18, 329.63, 440];
    for (let i = 0; i < totalSamples; i++) {
      const t = i / sampleRate;
      const beat = Math.floor(t * 2) % freqs.length;
      const envelope = Math.exp(-((t * 2) % 1) * 2.5);
      data[i] =
        (Math.sin(2 * Math.PI * freqs[beat] * t) * 0.45 +
          Math.sin(2 * Math.PI * freqs[beat] * 2 * t) * 0.2) *
        envelope;
    }

    setAudioBuffer(buffer);
    setFileName("omograb-synth-demo.wav");
    setPeaks(computeWaveformPeaks(data, 110));
    setTrimStart(0.5);
    setTrimEnd(4.5);
    pushToast("Generated 6.0s synth waveform for instant testing", "info");
  }

  function stopPlayback() {
    try {
      sourceNodeRef.current?.stop();
    } catch {
      // already stopped
    }
    sourceNodeRef.current = null;
    setPlaying(false);
  }

  function togglePlayback() {
    if (!audioBuffer) return;
    if (playing) {
      stopPlayback();
      return;
    }
    const ctx = getAudioCtx();
    if (ctx.state === "suspended") {
      ctx.resume();
    }
    const node = ctx.createBufferSource();
    node.buffer = audioBuffer;
    node.connect(ctx.destination);
    node.onended = () => setPlaying(false);
    const segLen = Math.max(0.1, trimEnd - trimStart);
    node.start(0, trimStart, segLen);
    sourceNodeRef.current = node;
    setPlaying(true);
  }

  async function handleExportWav() {
    if (!audioBuffer || !fileName) return;
    const sr = audioBuffer.sampleRate;
    const startSample = Math.floor(trimStart * sr);
    const endSample = Math.min(audioBuffer.length, Math.floor(trimEnd * sr));
    const channels: Float32Array[] = [];

    for (let ch = 0; ch < Math.min(2, audioBuffer.numberOfChannels); ch++) {
      channels.push(audioBuffer.getChannelData(ch).slice(startSample, endSample));
    }

    const wavBuffer = encodePcmWav(channels, sr);
    const blob = new Blob([wavBuffer], { type: "audio/wav" });
    const base = fileName.replace(/\.[^.]+$/, "");
    triggerBlobDownload(blob, `${base}-trimmed.wav`);

    await recordJob({
      jobType: "audio_extract",
      title: `Exported WAV (${formatTimecode(trimStart)} - ${formatTimecode(trimEnd)})`,
      engine: "webaudio_pcm_encoder",
      status: "completed",
      progress: 100,
      inputParams: { fileName, trimStart, trimEnd, sampleRate: sr },
      outputResult: { sizeBytes: blob.size, format: "audio/wav" },
    });
    pushToast(`Exported ${base}-trimmed.wav (${formatBytes(blob.size)})`, "success");
  }

  const duration = audioBuffer?.duration ?? 0;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
      <div className="xl:col-span-8 brutal-panel p-4 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <WaveformIcon size={20} />
            <h2 className="text-lg sm:text-xl font-bold">
              Audio Extractor & Waveform Trimmer
            </h2>
          </div>
          <Button variant="secondary" size="sm" onClick={handleGenerateTestTrack}>
            <SparkIcon size={15} />
            <span>Generate Test Track</span>
          </Button>
        </div>

        {!audioBuffer ? (
          <Dropzone
            accept="audio/*,video/*"
            title={
              decoding
                ? "Decoding audio waveform..."
                : "Drop an audio or video file to extract & trim"
            }
            subtitle="MP3, WAV, OGG, M4A, or MP4/WebM video — exports lossless 16-bit PCM WAV"
            onFileSelected={handleFileSelected}
          />
        ) : (
          <div className="space-y-4">
            <div className="brutal-well p-3 overflow-hidden">
              <canvas
                ref={canvasRef}
                width={840}
                height={180}
                className="w-full h-[140px] sm:h-[180px] block"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Button variant="primary" size="sm" onClick={togglePlayback}>
                  {playing ? <PauseIcon size={16} /> : <PlayIcon size={16} />}
                  <span>{playing ? "Stop" : "Play Selection"}</span>
                </Button>
                <span className="text-xs font-bold tabular-nums-mono px-2.5 py-1.5 brutal-well">
                  {audioBuffer.sampleRate} Hz · {audioBuffer.numberOfChannels}ch
                </span>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  stopPlayback();
                  setAudioBuffer(null);
                  setFileName(null);
                  setPeaks([]);
                }}
              >
                Clear Track
              </Button>
            </div>
          </div>
        )}
      </div>

      <div className="xl:col-span-4 brutal-panel p-4 sm:p-5 space-y-5">
        <div className="flex items-center justify-between pb-3 border-b-2 border-[var(--border-color)]">
          <h3 className="text-base font-bold">WAV Trim Range</h3>
          <Badge tone="lime">
            {formatTimecode(Math.max(0, trimEnd - trimStart))}
          </Badge>
        </div>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs font-bold">
              <label htmlFor="aud-in">Trim Start</label>
              <span className="tabular-nums-mono">{formatTimecode(trimStart)}</span>
            </div>
            <input
              id="aud-in"
              type="range"
              min={0}
              max={Math.max(0.1, duration)}
              step={0.1}
              value={trimStart}
              disabled={!audioBuffer}
              onChange={(e) =>
                setTrimStart(
                  Math.min(Number(e.target.value), Math.max(0, trimEnd - 0.3))
                )
              }
              className="brutal-range"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs font-bold">
              <label htmlFor="aud-out">Trim End</label>
              <span className="tabular-nums-mono">{formatTimecode(trimEnd)}</span>
            </div>
            <input
              id="aud-out"
              type="range"
              min={0}
              max={Math.max(0.1, duration)}
              step={0.1}
              value={trimEnd}
              disabled={!audioBuffer}
              onChange={(e) =>
                setTrimEnd(
                  Math.min(duration, Math.max(Number(e.target.value), trimStart + 0.3))
                )
              }
              className="brutal-range"
            />
          </div>
        </div>

        <Button
          variant="primary"
          size="lg"
          fullWidth
          disabled={!audioBuffer}
          onClick={handleExportWav}
        >
          <DownloadIcon size={18} />
          <span>Export 16-bit PCM WAV</span>
        </Button>
      </div>
    </div>
  );
}
