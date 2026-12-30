/**
 * Pure PCM 16-bit WAV encoder & Web Audio RMS acoustic highlight detector.
 * Works directly on decoded AudioBuffer channels with zero external dependencies.
 */

export function encodePcmWav(
  channels: Float32Array[],
  sampleRate: number
): ArrayBuffer {
  const numChannels = Math.max(1, Math.min(2, channels.length));
  const length = channels[0]?.length ?? 0;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = length * blockAlign;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  writeAscii(view, 0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(view, 8, "WAVE");
  writeAscii(view, 12, "fmt ");
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true); // bits per sample
  writeAscii(view, 36, "data");
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < length; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, channels[ch][i] ?? 0));
      const int16 = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
      view.setInt16(offset, int16, true);
      offset += 2;
    }
  }

  return buffer;
}

function writeAscii(view: DataView, offset: number, text: string): void {
  for (let i = 0; i < text.length; i++) {
    view.setUint8(offset + i, text.charCodeAt(i));
  }
}

export interface AcousticPeakWindow {
  startSeconds: number;
  endSeconds: number;
  energyScore: number;
}

/**
 * Analyzes mono PCM samples to detect high-energy highlight clip windows.
 * Used by the AI Clipping Lab's local acoustic engine (and fed to Gemini/OpenAI when configured).
 */
export function detectAcousticHighlights(
  samples: Float32Array,
  sampleRate: number,
  clipDurationSeconds = 12,
  maxClips = 4
): AcousticPeakWindow[] {
  if (samples.length === 0 || sampleRate <= 0) return [];

  const totalDuration = samples.length / sampleRate;
  const effectiveClip = Math.min(clipDurationSeconds, Math.max(2, totalDuration));
  const windowStepSec = Math.max(1, Math.floor(effectiveClip / 3));
  const stepSamples = Math.floor(windowStepSec * sampleRate);
  const clipSamples = Math.floor(effectiveClip * sampleRate);

  const candidates: { start: number; end: number; rms: number }[] = [];

  for (
    let startIdx = 0;
    startIdx + clipSamples <= samples.length;
    startIdx += stepSamples
  ) {
    let sumSq = 0;
    // Subsample every 8th sample for fast analysis on long recordings
    let count = 0;
    for (let i = startIdx; i < startIdx + clipSamples; i += 8) {
      const s = samples[i];
      sumSq += s * s;
      count++;
    }
    const rms = count > 0 ? Math.sqrt(sumSq / count) : 0;
    candidates.push({
      start: startIdx / sampleRate,
      end: Math.min(totalDuration, (startIdx + clipSamples) / sampleRate),
      rms,
    });
  }

  if (candidates.length === 0) {
    return [
      {
        startSeconds: 0,
        endSeconds: Number(totalDuration.toFixed(2)),
        energyScore: 82,
      },
    ];
  }

  const maxRms = Math.max(...candidates.map((c) => c.rms), 0.0001);
  candidates.sort((a, b) => b.rms - a.rms);

  const selected: AcousticPeakWindow[] = [];
  for (const cand of candidates) {
    if (selected.length >= maxClips) break;
    const overlaps = selected.some(
      (s) => Math.abs(s.startSeconds - cand.start) < effectiveClip * 0.65
    );
    if (overlaps) continue;

    const normalized = Math.round(
      Math.min(99, Math.max(54, (cand.rms / maxRms) * 96))
    );
    selected.push({
      startSeconds: Number(cand.start.toFixed(2)),
      endSeconds: Number(cand.end.toFixed(2)),
      energyScore: normalized,
    });
  }

  return selected.sort((a, b) => a.startSeconds - b.startSeconds);
}

/**
 * Downsamples PCM channel data into bar amplitudes [0..1] for Canvas waveform rendering.
 */
export function computeWaveformPeaks(
  samples: Float32Array,
  barCount = 120
): number[] {
  if (samples.length === 0 || barCount <= 0) return [];
  const blockSize = Math.max(1, Math.floor(samples.length / barCount));
  const peaks: number[] = [];

  for (let i = 0; i < barCount; i++) {
    const start = i * blockSize;
    let peak = 0;
    for (let j = 0; j < blockSize && start + j < samples.length; j += 4) {
      const val = Math.abs(samples[start + j]);
      if (val > peak) peak = val;
    }
    peaks.push(Math.min(1, peak));
  }

  return peaks;
}
