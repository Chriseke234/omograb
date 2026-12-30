"use client";

import React, { useEffect, useState } from "react";
import { DownloadIcon, ImageIcon, SparkIcon } from "@/components/icons/Icons";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Dropzone } from "@/components/ui/Dropzone";
import { useToast } from "@/components/ui/ToastProvider";
import {
  formatBytes,
  triggerBlobDownload,
} from "@/lib/media/format";
import {
  processImageFile,
  type ImageProcessResult,
  type OutputImageFormat,
} from "@/lib/media/image";
import { recordJob } from "@/services/api";

const SAMPLE_UNSPLASH_URL =
  "https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=1600&q=85";

export function ImageTool() {
  const { pushToast } = useToast();
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [format, setFormat] = useState<OutputImageFormat>("image/webp");
  const [quality, setQuality] = useState<number>(82);
  const [aspectCrop, setAspectCrop] = useState<
    "original" | "16:9" | "9:16" | "1:1" | "4:5"
  >("original");
  const [maxWidth, setMaxWidth] = useState<number>(1920);
  const [result, setResult] = useState<ImageProcessResult | null>(null);
  const [processing, setProcessing] = useState(false);
  const [comparePos, setComparePos] = useState(50);

  useEffect(() => {
    return () => {
      if (sourceUrl) URL.revokeObjectURL(sourceUrl);
    };
  }, [sourceUrl]);

  useEffect(() => {
    return () => {
      if (result?.objectUrl) URL.revokeObjectURL(result.objectUrl);
    };
  }, [result]);

  async function runConversion(
    file: File,
    opts?: {
      fmt?: OutputImageFormat;
      q?: number;
      crop?: "original" | "16:9" | "9:16" | "1:1" | "4:5";
      maxW?: number;
    }
  ) {
    setProcessing(true);
    try {
      const next = await processImageFile(file, {
        format: opts?.fmt ?? format,
        quality: (opts?.q ?? quality) / 100,
        aspectCrop: opts?.crop ?? aspectCrop,
        maxWidth: opts?.maxW ?? maxWidth,
      });
      setResult(next);
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : "Image processing failed",
        "error"
      );
    } finally {
      setProcessing(false);
    }
  }

  function handleSelectFile(file: File) {
    if (!file.type.startsWith("image/")) {
      pushToast("Please choose an image file (PNG, JPEG, WebP, AVIF).", "error");
      return;
    }
    setSourceFile(file);
    setSourceUrl(URL.createObjectURL(file));
    runConversion(file);
  }

  async function handleLoadSample() {
    setProcessing(true);
    try {
      const res = await fetch(SAMPLE_UNSPLASH_URL);
      const blob = await res.blob();
      const sampleFile = new File([blob], "unsplash-circuit-board.jpg", {
        type: blob.type || "image/jpeg",
      });
      handleSelectFile(sampleFile);
      pushToast("Loaded sample Unsplash photo", "info");
    } catch {
      pushToast("Could not fetch sample Unsplash image", "error");
      setProcessing(false);
    }
  }

  async function handleDownload() {
    if (!result || !sourceFile) return;
    const ext =
      result.mimeType === "image/webp"
        ? "webp"
        : result.mimeType === "image/jpeg"
          ? "jpg"
          : "png";
    const baseName = sourceFile.name.replace(/\.[^.]+$/, "");
    triggerBlobDownload(result.blob, `${baseName}-omograb.${ext}`);

    await recordJob({
      jobType: "image_convert",
      title: `Converted ${sourceFile.name} to ${ext.toUpperCase()}`,
      engine: "canvas_browser",
      status: "completed",
      progress: 100,
      inputParams: { format: result.mimeType, quality, aspectCrop, maxWidth },
      outputResult: {
        width: result.width,
        height: result.height,
        sizeBytes: result.sizeBytes,
      },
    });
    pushToast(`Downloaded ${baseName}-omograb.${ext}`, "success");
  }

  const savingsPct =
    sourceFile && result
      ? Math.round(((sourceFile.size - result.sizeBytes) / sourceFile.size) * 100)
      : 0;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
      {/* Main Stage */}
      <div className="xl:col-span-8 brutal-panel p-4 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <ImageIcon size={20} />
            <h2 className="text-lg sm:text-xl font-bold">
              Image Converter & Compressor
            </h2>
          </div>
          <Button variant="secondary" size="sm" onClick={handleLoadSample}>
            <SparkIcon size={15} />
            <span>Load Sample Photo</span>
          </Button>
        </div>

        {!sourceFile ? (
          <Dropzone
            accept="image/*"
            title="Drop an image here or click to browse"
            subtitle="PNG, JPEG, WebP, or AVIF — processed locally in your browser with instant byte comparison"
            onFileSelected={handleSelectFile}
          />
        ) : (
          <div className="space-y-4">
            {/* Before / After Interactive Comparison Frame */}
            <div className="relative w-full aspect-video max-h-[440px] brutal-well overflow-hidden select-none">
              {result && sourceUrl ? (
                <>
                  <img
                    src={result.objectUrl}
                    alt="Compressed output preview"
                    className="w-full h-full object-contain bg-[#1a1917]"
                  />
                  <div
                    className="absolute inset-0 overflow-hidden"
                    style={{ clipPath: `inset(0 ${100 - comparePos}% 0 0)` }}
                  >
                    <img
                      src={sourceUrl}
                      alt="Original input preview"
                      className="w-full h-full object-contain bg-[#1a1917]"
                    />
                  </div>
                  <div
                    className="absolute inset-y-0 w-[3px] bg-[var(--accent-lime)] pointer-events-none"
                    style={{ left: `${comparePos}%` }}
                  />
                  <span className="absolute top-3 left-3 px-2 py-0.5 text-xs font-bold bg-[var(--ink-primary)] text-[var(--ink-inverse)] border border-[var(--bg-surface)] tabular-nums-mono">
                    ORIGINAL ({formatBytes(sourceFile.size)})
                  </span>
                  <span className="absolute top-3 right-3 px-2 py-0.5 text-xs font-bold bg-[var(--accent-lime)] text-[var(--ink-primary)] border-2 border-[var(--border-color)] tabular-nums-mono">
                    OUTPUT ({formatBytes(result.sizeBytes)})
                  </span>
                </>
              ) : (
                <div className="w-full h-full flex items-center justify-center text-sm font-bold">
                  {processing ? "Encoding image..." : "Preparing preview..."}
                </div>
              )}
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              <label
                htmlFor="compare-slider"
                className="text-xs font-bold whitespace-nowrap"
              >
                Split Compare
              </label>
              <input
                id="compare-slider"
                type="range"
                min={0}
                max={100}
                value={comparePos}
                onChange={(e) => setComparePos(Number(e.target.value))}
                className="brutal-range flex-1"
              />
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setSourceFile(null);
                  setSourceUrl(null);
                  setResult(null);
                }}
              >
                Replace File
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Inspector Controls */}
      <div className="xl:col-span-4 brutal-panel p-4 sm:p-5 space-y-5">
        <div className="flex items-center justify-between gap-2 pb-3 border-b-2 border-[var(--border-color)]">
          <h3 className="text-base font-bold">Output Settings</h3>
          {result && (
            <Badge tone={savingsPct >= 0 ? "mint" : "amber"}>
              {savingsPct >= 0 ? `-${savingsPct}%` : `+${Math.abs(savingsPct)}%`}
            </Badge>
          )}
        </div>

        {/* Format */}
        <div className="space-y-2">
          <span className="block text-xs font-bold uppercase tracking-wide text-[var(--ink-secondary)]">
            Format
          </span>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { value: "image/webp", label: "WebP" },
                { value: "image/jpeg", label: "JPEG" },
                { value: "image/png", label: "PNG" },
              ] as const
            ).map((opt) => (
              <Button
                key={opt.value}
                size="sm"
                variant={format === opt.value ? "primary" : "secondary"}
                onClick={() => {
                  setFormat(opt.value);
                  if (sourceFile) runConversion(sourceFile, { fmt: opt.value });
                }}
              >
                {opt.label}
              </Button>
            ))}
          </div>
        </div>

        {/* Quality */}
        {format !== "image/png" && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-bold">
              <label htmlFor="img-quality">Compression Quality</label>
              <span className="tabular-nums-mono">{quality}%</span>
            </div>
            <input
              id="img-quality"
              type="range"
              min={15}
              max={100}
              value={quality}
              onChange={(e) => {
                const q = Number(e.target.value);
                setQuality(q);
                if (sourceFile) runConversion(sourceFile, { q });
              }}
              className="brutal-range"
            />
          </div>
        )}

        {/* Aspect Ratio */}
        <div className="space-y-2">
          <span className="block text-xs font-bold uppercase tracking-wide text-[var(--ink-secondary)]">
            Social Aspect Crop
          </span>
          <div className="grid grid-cols-5 gap-1.5">
            {(["original", "16:9", "9:16", "1:1", "4:5"] as const).map((ratio) => (
              <button
                key={ratio}
                type="button"
                onClick={() => {
                  setAspectCrop(ratio);
                  if (sourceFile) runConversion(sourceFile, { crop: ratio });
                }}
                className={[
                  "py-2 text-xs font-bold border-2 border-[var(--border-color)] rounded-[3px] cursor-pointer tabular-nums-mono",
                  aspectCrop === ratio
                    ? "bg-[var(--accent-lime)]"
                    : "bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)]",
                ].join(" ")}
              >
                {ratio === "original" ? "Orig" : ratio}
              </button>
            ))}
          </div>
        </div>

        {/* Max Width */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-bold">
            <label htmlFor="img-max-width">Max Width (px)</label>
            <span className="tabular-nums-mono">{maxWidth}px</span>
          </div>
          <input
            id="img-max-width"
            type="range"
            min={320}
            max={3840}
            step={64}
            value={maxWidth}
            onChange={(e) => {
              const w = Number(e.target.value);
              setMaxWidth(w);
              if (sourceFile) runConversion(sourceFile, { maxW: w });
            }}
            className="brutal-range"
          />
        </div>

        {/* Metrics */}
        {result && (
          <div className="brutal-well p-3 grid grid-cols-2 gap-3 text-xs">
            <div>
              <div className="text-[var(--ink-secondary)] font-semibold">
                Dimensions
              </div>
              <div className="font-bold tabular-nums-mono mt-0.5">
                {result.width} × {result.height}
              </div>
            </div>
            <div>
              <div className="text-[var(--ink-secondary)] font-semibold">
                Output Size
              </div>
              <div className="font-bold tabular-nums-mono mt-0.5">
                {formatBytes(result.sizeBytes)}
              </div>
            </div>
          </div>
        )}

        <Button
          variant="primary"
          size="lg"
          fullWidth
          disabled={!result || processing}
          onClick={handleDownload}
        >
          <DownloadIcon size={18} />
          <span>{processing ? "Encoding..." : "Export Processed Image"}</span>
        </Button>
      </div>
    </div>
  );
}
