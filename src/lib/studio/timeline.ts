/**
 * Immutable multi-track video timeline engine (CapCut / Canva magnetic V1 + T1 model).
 * Pure functions so Split, Trim, Delete, and Playhead resolution are 100% testable.
 */

export interface TimelineVideoClip {
  id: string;
  label: string;
  sourceUrl: string;
  sourceDuration: number;
  inOffset: number;
  duration: number;
  startTime: number;
  accentColor: string;
}

export interface TimedOverlayItem {
  id: string;
  type: "text" | "badge";
  text: string;
  startTime: number;
  endTime: number;
  xPct: number; // 0..100
  yPct: number; // 0..100
  fontSize: number;
  color: string;
  bgColor: string;
}

/**
 * Packs V1 video clips magnetically from t=0 without gaps.
 */
export function recalculateClipStarts(
  clips: TimelineVideoClip[]
): TimelineVideoClip[] {
  let cursor = 0;
  return clips.map((clip) => {
    const startTime = Number(cursor.toFixed(3));
    cursor += Math.max(0.2, clip.duration);
    return { ...clip, startTime };
  });
}

export function computeTotalTimelineDuration(
  clips: TimelineVideoClip[],
  overlays: TimedOverlayItem[]
): number {
  const videoEnd = clips.reduce(
    (max, clip) => Math.max(max, clip.startTime + clip.duration),
    0
  );
  const overlayEnd = overlays.reduce(
    (max, ov) => Math.max(max, ov.endTime),
    0
  );
  return Number(Math.max(videoEnd, overlayEnd, 0).toFixed(3));
}

export function findActiveClipAtTime(
  clips: TimelineVideoClip[],
  playheadSec: number
): { clip: TimelineVideoClip; localTime: number } | null {
  for (const clip of clips) {
    const end = clip.startTime + clip.duration;
    if (playheadSec >= clip.startTime && playheadSec < end) {
      return {
        clip,
        localTime: Number(
          (clip.inOffset + (playheadSec - clip.startTime)).toFixed(3)
        ),
      };
    }
  }
  // If playhead is exactly at the end, hold the last frame of the final clip
  if (clips.length > 0) {
    const last = clips[clips.length - 1];
    if (playheadSec >= last.startTime) {
      return {
        clip: last,
        localTime: Number(
          Math.min(last.sourceDuration, last.inOffset + last.duration).toFixed(3)
        ),
      };
    }
  }
  return null;
}

/**
 * Splits a selected clip cleanly into two contiguous clips at playheadSec.
 */
export function splitClipAtTime(
  clips: TimelineVideoClip[],
  clipId: string,
  playheadSec: number
): TimelineVideoClip[] {
  const idx = clips.findIndex((c) => c.id === clipId);
  if (idx === -1) return clips;

  const target = clips[idx];
  const offsetIntoClip = playheadSec - target.startTime;
  if (offsetIntoClip < 0.25 || target.duration - offsetIntoClip < 0.25) {
    return clips;
  }

  const first: TimelineVideoClip = {
    ...target,
    duration: Number(offsetIntoClip.toFixed(3)),
  };

  const second: TimelineVideoClip = {
    ...target,
    id: `${target.id}-part-${Date.now().toString(36)}`,
    label: `${target.label} (B)`,
    inOffset: Number((target.inOffset + offsetIntoClip).toFixed(3)),
    duration: Number((target.duration - offsetIntoClip).toFixed(3)),
  };

  const next = [...clips.slice(0, idx), first, second, ...clips.slice(idx + 1)];
  return recalculateClipStarts(next);
}

export function getActiveOverlaysAtTime(
  overlays: TimedOverlayItem[],
  playheadSec: number
): TimedOverlayItem[] {
  return overlays.filter(
    (ov) => playheadSec >= ov.startTime && playheadSec <= ov.endTime
  );
}
