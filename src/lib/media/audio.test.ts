import { describe, expect, it } from "vitest";
import {
  computeWaveformPeaks,
  detectAcousticHighlights,
  encodePcmWav,
} from "@/lib/media/audio";
import {
  computeAspectRatioLabel,
  formatBytes,
  formatTimecode,
} from "@/lib/media/format";
import { computeScaledDimensions } from "@/lib/media/video-scaler";

describe("Audio & Media Processing Engines", () => {
  it("encodes a valid 16-bit PCM RIFF/WAVE binary buffer", () => {
    const sampleRate = 8000;
    const mono = new Float32Array(sampleRate); // 1 second
    for (let i = 0; i < mono.length; i++) {
      mono[i] = Math.sin((2 * Math.PI * 440 * i) / sampleRate) * 0.5;
    }

    const wav = encodePcmWav([mono], sampleRate);
    expect(wav.byteLength).toBe(44 + sampleRate * 2);

    const view = new DataView(wav);
    const riff = String.fromCharCode(
      view.getUint8(0),
      view.getUint8(1),
      view.getUint8(2),
      view.getUint8(3)
    );
    const wave = String.fromCharCode(
      view.getUint8(8),
      view.getUint8(9),
      view.getUint8(10),
      view.getUint8(11)
    );
    expect(riff).toBe("RIFF");
    expect(wave).toBe("WAVE");
    expect(view.getUint32(24, true)).toBe(sampleRate);
  });

  it("detects high-energy acoustic highlight segments", () => {
    const sr = 4000;
    const totalSec = 16;
    const samples = new Float32Array(sr * totalSec);
    // Inject strong signal between 6s and 10s
    for (let i = 6 * sr; i < 10 * sr; i++) {
      samples[i] = 0.85 * Math.sin((2 * Math.PI * 300 * i) / sr);
    }

    const highlights = detectAcousticHighlights(samples, sr, 4, 3);
    expect(highlights.length).toBeGreaterThan(0);
    const strongest = highlights.reduce((a, b) =>
      b.energyScore > a.energyScore ? b : a
    );
    expect(strongest.startSeconds).toBeGreaterThanOrEqual(4);
    expect(strongest.startSeconds).toBeLessThanOrEqual(9);
  });

  it("downsamples waveform peaks and formats measurements accurately", () => {
    const samples = new Float32Array([0, 0.5, -0.8, 0.2, 0, -0.4, 0.9, 0.1]);
    const peaks = computeWaveformPeaks(samples, 4);
    expect(peaks).toHaveLength(4);
    expect(formatBytes(1536)).toBe("1.5 KB");
    expect(formatTimecode(65.4)).toBe("01:05.4");
    expect(computeAspectRatioLabel(1920, 1080)).toBe("16:9");
  });

  it("computes even-pixel 180p, 480p, 720p, 2K, and 4K dimensions preserving aspect ratio", () => {
    expect(computeScaledDimensions(1920, 1080, 180)).toEqual({ width: 320, height: 180 });
    expect(computeScaledDimensions(1920, 1080, 480)).toEqual({ width: 852, height: 480 });
    expect(computeScaledDimensions(1920, 1080, 720)).toEqual({ width: 1280, height: 720 });
    expect(computeScaledDimensions(1920, 1080, 1440)).toEqual({ width: 2560, height: 1440 });
    expect(computeScaledDimensions(1920, 1080, 2160)).toEqual({ width: 3840, height: 2160 });
    // Portrait 9:16
    expect(computeScaledDimensions(1080, 1920, 720)).toEqual({ width: 720, height: 1280 });
  });
});
