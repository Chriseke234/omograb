/**
 * Client-side Canvas image conversion, compression, and resizing utility.
 */

export type OutputImageFormat = "image/webp" | "image/jpeg" | "image/png";

export interface ImageProcessOptions {
  format: OutputImageFormat;
  quality: number; // 0.1 - 1.0
  maxWidth?: number;
  maxHeight?: number;
  aspectCrop?: "original" | "16:9" | "9:16" | "1:1" | "4:5";
}

export interface ImageProcessResult {
  blob: Blob;
  objectUrl: string;
  width: number;
  height: number;
  sizeBytes: number;
  mimeType: OutputImageFormat;
}

export async function processImageFile(
  file: File | Blob,
  options: ImageProcessOptions
): Promise<ImageProcessResult> {
  const bitmap = await createImageBitmap(file);
  try {
    let sx = 0;
    let sy = 0;
    let sw = bitmap.width;
    let sh = bitmap.height;

    if (options.aspectCrop && options.aspectCrop !== "original") {
      const targetRatioMap: Record<string, number> = {
        "16:9": 16 / 9,
        "9:16": 9 / 16,
        "1:1": 1,
        "4:5": 4 / 5,
      };
      const targetRatio = targetRatioMap[options.aspectCrop];
      const currentRatio = sw / sh;
      if (currentRatio > targetRatio) {
        sw = Math.round(sh * targetRatio);
        sx = Math.round((bitmap.width - sw) / 2);
      } else {
        sh = Math.round(sw / targetRatio);
        sy = Math.round((bitmap.height - sh) / 2);
      }
    }

    let outW = sw;
    let outH = sh;

    if (options.maxWidth && outW > options.maxWidth) {
      const scale = options.maxWidth / outW;
      outW = Math.round(outW * scale);
      outH = Math.round(outH * scale);
    }
    if (options.maxHeight && outH > options.maxHeight) {
      const scale = options.maxHeight / outH;
      outW = Math.round(outW * scale);
      outH = Math.round(outH * scale);
    }

    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, outW);
    canvas.height = Math.max(1, outH);
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("2D Canvas context is unavailable in this browser.");
    }

    if (options.format === "image/jpeg") {
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (result) => {
          if (result) resolve(result);
          else reject(new Error("Failed to encode image blob."));
        },
        options.format,
        options.format === "image/png" ? undefined : options.quality
      );
    });

    return {
      blob,
      objectUrl: URL.createObjectURL(blob),
      width: canvas.width,
      height: canvas.height,
      sizeBytes: blob.size,
      mimeType: options.format,
    };
  } finally {
    bitmap.close();
  }
}
