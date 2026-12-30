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
});
