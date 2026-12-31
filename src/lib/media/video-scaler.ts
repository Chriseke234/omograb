/**
 * Browser-native video resolution scaler (180p, 480p, 720p, 1080p, 2K, 4K).
 * Preserves the source video's exact aspect ratio and audio track using
 * Canvas + Web Audio + MediaRecorder.
 */

export type TargetResolutionKey =
  | "180p"
  | "480p"
  | "720p"
  | "1080p"
  | "2k"
  | "4k";

export interface ResolutionPreset {
  key: TargetResolutionKey;
  label: string;
  shortSide: number;
  videoBitsPerSecond: number;
}

export const RESOLUTION_PRESETS: ResolutionPreset[] = [
  { key: "180p", label: "180p", shortSide: 180, videoBitsPerSecond: 450_000 },
  { key: "480p", label: "480p", shortSide: 480, videoBitsPerSecond: 1_500_000 },
  { key: "720p", label: "720p", shortSide: 720, videoBitsPerSecond: 3_500_000 },
  { key: "1080p", label: "1080p", shortSide: 1080, videoBitsPerSecond: 6_000_000 },
  { key: "2k", label: "2K", shortSide: 1440, videoBitsPerSecond: 10_000_000 },
  { key: "4k", label: "4K", shortSide: 2160, videoBitsPerSecond: 16_000_000 },
];

export function computeScaledDimensions(
  srcWidth: number,
  srcHeight: number,
  targetShortSide: number
): { width: number; height: number } {
  const safeW = Math.max(16, srcWidth || 1280);
  const safeH = Math.max(16, srcHeight || 720);
  const isLandscape = safeW >= safeH;

  let width: number;
  let height: number;
  if (isLandscape) {
    height = targetShortSide;
    width = Math.round((safeW / safeH) * targetShortSide);
  } else {
    width = targetShortSide;
    height = Math.round((safeH / safeW) * targetShortSide);
  }

  // Ensure even pixel dimensions for video encoders
  return {
    width: Math.max(2, width - (width % 2)),
    height: Math.max(2, height - (height % 2)),
  };
}

export async function transcodeVideoToResolution(
  sourceUrl: string,
  preset: ResolutionPreset,
  onProgress: (percent: number) => void
): Promise<{ blob: Blob; width: number; height: number; extension: string }> {
  if (typeof MediaRecorder === "undefined") {
    throw new Error("Video resolution export is not supported in this browser.");
  }

  onProgress(5);
  const response = await fetch(sourceUrl);
  if (!response.ok) {
    throw new Error("Could not fetch source video stream for scaling.");
  }
  const sourceBlob = await response.blob();
  const objectUrl = URL.createObjectURL(sourceBlob);

  const video = document.createElement("video");
  video.src = objectUrl;
  video.muted = false;
  video.playsInline = true;
  video.preload = "auto";

  try {
    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () =>
        reject(new Error("Failed to decode source video for scaling."));
    });

    const { width, height } = computeScaledDimensions(
      video.videoWidth,
      video.videoHeight,
      preset.shortSide
    );

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D context unavailable.");

    const canvasStream = canvas.captureStream(30);

    // Attach original audio track when available
    let audioCtx: AudioContext | null = null;
    try {
      audioCtx = new AudioContext();
      const sourceNode = audioCtx.createMediaElementSource(video);
      const destNode = audioCtx.createMediaStreamDestination();
      sourceNode.connect(destNode);
      destNode.stream.getAudioTracks().forEach((track) => {
        canvasStream.addTrack(track);
      });
    } catch {
      // Proceed with video-only track if audio routing is blocked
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
    const extension = mimeType.includes("mp4") ? "mp4" : "webm";

    const recorder = new MediaRecorder(canvasStream, {
      mimeType,
      videoBitsPerSecond: preset.videoBitsPerSecond,
    });
    const chunks: Blob[] = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) chunks.push(ev.data);
    };

    const finished = new Promise<Blob>((resolve) => {
      recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
    });

    video.currentTime = 0;
    recorder.start(200);
    await video.play();

    const duration = Math.max(0.5, video.duration || 1);
    const drawFrame = () => {
      if (video.ended || video.paused) {
        if (recorder.state !== "inactive") recorder.stop();
        return;
      }
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(video, 0, 0, width, height);
      const pct = Math.min(
        98,
        Math.max(10, Math.round((video.currentTime / duration) * 100))
      );
      onProgress(pct);
      requestAnimationFrame(drawFrame);
    };
    requestAnimationFrame(drawFrame);

    video.onended = () => {
      if (recorder.state !== "inactive") recorder.stop();
    };

    const outputBlob = await finished;
    onProgress(100);
    if (audioCtx) {
      await audioCtx.close().catch(() => {});
    }

    return { blob: outputBlob, width, height, extension };
  } finally {
    video.pause();
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(objectUrl);
  }
}
