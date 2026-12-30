"use client";

import React, { useState } from "react";
import { InfoIcon } from "@/components/icons/Icons";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Dropzone } from "@/components/ui/Dropzone";
import {
  computeAspectRatioLabel,
  formatBytes,
  formatTimecode,
} from "@/lib/media/format";

interface InspectedMetadata {
  name: string;
  mimeType: string;
  sizeBytes: number;
  lastModified: string;
  sha256: string;
  width?: number;
  height?: number;
  aspectRatio?: string;
  durationSeconds?: number;
  estimatedBitrateKbps?: number;
}

export function InspectorTool() {
  const [meta, setMeta] = useState<InspectedMetadata | null>(null);
  const [busy, setBusy] = useState(false);

  async function inspectFile(file: File) {
    setBusy(true);
    try {
      const buf = await file.arrayBuffer();
      const digest = await crypto.subtle.digest("SHA-256", buf);
      const hashHex = Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");

      const info: InspectedMetadata = {
        name: file.name,
        mimeType: file.type || "application/octet-stream",
        sizeBytes: file.size,
        lastModified: new Date(file.lastModified).toLocaleString(),
        sha256: hashHex,
      };

      if (file.type.startsWith("image/")) {
        const bmp = await createImageBitmap(file);
        info.width = bmp.width;
        info.height = bmp.height;
        info.aspectRatio = computeAspectRatioLabel(bmp.width, bmp.height);
        bmp.close();
      } else if (
        file.type.startsWith("video/") ||
        file.type.startsWith("audio/")
      ) {
        const url = URL.createObjectURL(file);
        await new Promise<void>((resolve) => {
          const el = document.createElement(
            file.type.startsWith("video/") ? "video" : "audio"
          );
          el.preload = "metadata";
          el.src = url;
          el.onloadedmetadata = () => {
            info.durationSeconds = el.duration;
            if (el instanceof HTMLVideoElement) {
              info.width = el.videoWidth;
              info.height = el.videoHeight;
              info.aspectRatio = computeAspectRatioLabel(
                el.videoWidth,
                el.videoHeight
              );
            }
            if (el.duration > 0) {
              info.estimatedBitrateKbps = Math.round(
                (file.size * 8) / el.duration / 1000
              );
            }
            URL.revokeObjectURL(url);
            resolve();
          };
          el.onerror = () => {
            URL.revokeObjectURL(url);
            resolve();
          };
        });
      }

      setMeta(info);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="brutal-panel p-4 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <InfoIcon size={20} />
          <h2 className="text-lg sm:text-xl font-bold">
            Media & Checksum Inspector
          </h2>
        </div>
        {meta && (
          <Button variant="secondary" size="sm" onClick={() => setMeta(null)}>
            Inspect Another File
          </Button>
        )}
      </div>

      {!meta ? (
        <Dropzone
          accept="image/*,video/*,audio/*"
          title={busy ? "Computing metadata & SHA-256..." : "Drop any media file to inspect"}
          subtitle="Reads resolution, aspect ratio, duration, bitrate, MIME type, and SHA-256 hash locally"
          onFileSelected={inspectFile}
        />
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="lime">{meta.mimeType}</Badge>
            <Badge tone="neutral">{formatBytes(meta.sizeBytes)}</Badge>
            {meta.aspectRatio && <Badge tone="cobalt">{meta.aspectRatio}</Badge>}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div className="brutal-well p-3.5">
              <div className="text-xs font-bold text-[var(--ink-secondary)]">
                Filename
              </div>
              <div className="mt-1 text-sm font-bold break-all">{meta.name}</div>
            </div>
            <div className="brutal-well p-3.5">
              <div className="text-xs font-bold text-[var(--ink-secondary)]">
                Exact Byte Size
              </div>
              <div className="mt-1 text-sm font-bold tabular-nums-mono">
                {meta.sizeBytes.toLocaleString()} bytes
              </div>
            </div>
            <div className="brutal-well p-3.5">
              <div className="text-xs font-bold text-[var(--ink-secondary)]">
                Last Modified
              </div>
              <div className="mt-1 text-sm font-bold tabular-nums-mono">
                {meta.lastModified}
              </div>
            </div>
            {meta.width && meta.height && (
              <div className="brutal-well p-3.5">
                <div className="text-xs font-bold text-[var(--ink-secondary)]">
                  Dimensions
                </div>
                <div className="mt-1 text-sm font-bold tabular-nums-mono">
                  {meta.width} × {meta.height} px
                </div>
              </div>
            )}
            {meta.durationSeconds !== undefined && (
              <div className="brutal-well p-3.5">
                <div className="text-xs font-bold text-[var(--ink-secondary)]">
                  Duration
                </div>
                <div className="mt-1 text-sm font-bold tabular-nums-mono">
                  {formatTimecode(meta.durationSeconds)}
                </div>
              </div>
            )}
            {meta.estimatedBitrateKbps !== undefined && (
              <div className="brutal-well p-3.5">
                <div className="text-xs font-bold text-[var(--ink-secondary)]">
                  Est. Bitrate
                </div>
                <div className="mt-1 text-sm font-bold tabular-nums-mono">
                  {meta.estimatedBitrateKbps.toLocaleString()} kbps
                </div>
              </div>
            )}
          </div>

          <div className="brutal-well p-3.5">
            <div className="text-xs font-bold text-[var(--ink-secondary)]">
              SHA-256 Integrity Digest
            </div>
            <div className="mt-1 text-xs font-bold tabular-nums-mono break-all">
              {meta.sha256}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
