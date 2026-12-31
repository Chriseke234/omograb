import { describe, expect, it } from "vitest";
import {
  computeTotalTimelineDuration,
  findActiveClipAtTime,
  getActiveOverlaysAtTime,
  recalculateClipStarts,
  splitClipAtTime,
  type TimedOverlayItem,
  type TimelineVideoClip,
} from "@/lib/studio/timeline";

describe("Creative Studio Multi-Track Timeline Engine", () => {
  const baseClips: TimelineVideoClip[] = [
    {
      id: "c1",
      label: "Intro",
      sourceUrl: "blob:intro",
      sourceDuration: 6,
      inOffset: 0,
      duration: 6,
      startTime: 0,
      accentColor: "#C8FF00",
    },
    {
      id: "c2",
      label: "Main",
      sourceUrl: "blob:main",
      sourceDuration: 10,
      inOffset: 1,
      duration: 4,
      startTime: 6,
      accentColor: "#2554FF",
    },
  ];

  it("packs clips magnetically and computes total duration", () => {
    const packed = recalculateClipStarts([
      { ...baseClips[0], startTime: 5 },
      { ...baseClips[1], startTime: 20 },
    ]);
    expect(packed[0].startTime).toBe(0);
    expect(packed[1].startTime).toBe(6);
    expect(computeTotalTimelineDuration(packed, [])).toBe(10);
  });

  it("resolves active clip and source localTime at any playhead timestamp", () => {
    const hit = findActiveClipAtTime(baseClips, 7.5);
    expect(hit?.clip.id).toBe("c2");
    // c2 starts at 6s with inOffset 1s -> at 7.5s, localTime is 2.5s
    expect(hit?.localTime).toBe(2.5);
  });

  it("splits a clip cleanly at playhead into two contiguous segments", () => {
    const split = splitClipAtTime(baseClips, "c1", 2.5);
    expect(split).toHaveLength(3);
    expect(split[0].duration).toBe(2.5);
    expect(split[1].inOffset).toBe(2.5);
    expect(split[1].duration).toBe(3.5);
    expect(split[1].startTime).toBe(2.5);
    expect(split[2].startTime).toBe(6);
  });

  it("filters timed overlays active at the current playhead", () => {
    const overlays: TimedOverlayItem[] = [
      {
        id: "ov1",
        type: "text",
        text: "TITLE",
        startTime: 0,
        endTime: 3,
        xPct: 10,
        yPct: 75,
        fontSize: 64,
        color: "#FFFFFF",
        bgColor: "#111111",
      },
      {
        id: "ov2",
        type: "badge",
        text: "OUTRO",
        startTime: 5,
        endTime: 9,
        xPct: 10,
        yPct: 15,
        fontSize: 28,
        color: "#111111",
        bgColor: "#C8FF00",
      },
    ];
    expect(getActiveOverlaysAtTime(overlays, 2).map((o) => o.id)).toEqual(["ov1"]);
    expect(getActiveOverlaysAtTime(overlays, 6).map((o) => o.id)).toEqual(["ov2"]);
    expect(getActiveOverlaysAtTime(overlays, 4)).toHaveLength(0);
  });
});
