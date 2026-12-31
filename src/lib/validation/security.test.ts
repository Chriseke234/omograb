import { describe, expect, it } from "vitest";
import {
  CreateJobRequestSchema,
  validateAuthorisedMediaUrl,
  validateDownloadMediaUrl,
} from "@/lib/validation/security";

describe("SSRF & Media URL Validators", () => {
  it("allows Twitter/X, Facebook, Pinterest, YouTube, Vimeo, and Unsplash HTTPS URLs", () => {
    expect(
      validateAuthorisedMediaUrl("https://x.com/nasa/status/1800000000000000000")
    ).toMatchObject({ valid: true, provider: "twitter" });

    expect(
      validateAuthorisedMediaUrl("https://twitter.com/nasa/status/1800000000000000000")
    ).toMatchObject({ valid: true, provider: "twitter" });

    expect(
      validateAuthorisedMediaUrl("https://fb.watch/abc123xyz/")
    ).toMatchObject({ valid: true, provider: "facebook" });

    expect(
      validateAuthorisedMediaUrl("https://www.fb.watch/abc123xyz/")
    ).toMatchObject({ valid: true, provider: "facebook" });

    expect(
      validateAuthorisedMediaUrl("https://mbasic.facebook.com/watch/?v=123456")
    ).toMatchObject({ valid: true, provider: "facebook" });

    expect(
      validateAuthorisedMediaUrl("https://fb.com/share/v/abc123/")
    ).toMatchObject({ valid: true, provider: "facebook" });

    expect(
      validateAuthorisedMediaUrl("https://www.pinterest.com/pin/123456789/")
    ).toMatchObject({ valid: true, provider: "pinterest" });

    expect(
      validateAuthorisedMediaUrl("https://pin.it/abc1234")
    ).toMatchObject({ valid: true, provider: "pinterest" });

    expect(
      validateAuthorisedMediaUrl("https://www.reddit.com/r/videos/comments/abc123/demo_clip/")
    ).toMatchObject({ valid: true, provider: "reddit" });

    expect(
      validateAuthorisedMediaUrl("https://redd.it/abc123")
    ).toMatchObject({ valid: true, provider: "reddit" });

    expect(
      validateAuthorisedMediaUrl("https://www.instagram.com/reel/Cx12345abc/")
    ).toMatchObject({ valid: true, provider: "instagram" });

    expect(
      validateAuthorisedMediaUrl("https://instagr.am/p/Cx12345abc/")
    ).toMatchObject({ valid: true, provider: "instagram" });

    expect(
      validateAuthorisedMediaUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ")
    ).toMatchObject({ valid: true, provider: "youtube" });

    expect(
      validateAuthorisedMediaUrl("https://vimeo.com/76979871")
    ).toMatchObject({ valid: true, provider: "vimeo" });

    expect(
      validateAuthorisedMediaUrl(
        "https://images.unsplash.com/photo-1518770660439-4636190af475"
      )
    ).toMatchObject({ valid: true, provider: "unsplash" });
  });

  it("blocks private/local SSRF targets and non-HTTPS schemes", () => {
    expect(validateAuthorisedMediaUrl("http://localhost:3000/api").valid).toBe(
      false
    );
    expect(validateAuthorisedMediaUrl("https://127.0.0.1/admin").valid).toBe(
      false
    );
    expect(validateAuthorisedMediaUrl("https://192.168.1.1/").valid).toBe(false);
    expect(
      validateAuthorisedMediaUrl("https://169.254.169.254/latest").valid
    ).toBe(false);
    expect(
      validateAuthorisedMediaUrl("https://evil.example.com/file.mp4").valid
    ).toBe(false);
  });

  it("restricts /api/media/download strictly to official video CDNs", () => {
    expect(
      validateDownloadMediaUrl(
        "https://video.twimg.com/ext_tw_video/123/pu/vid/720x1280/demo.mp4"
      ).valid
    ).toBe(true);
    expect(
      validateDownloadMediaUrl(
        "https://v1.pinimg.com/videos/mc/720p/aa/bb/cc/demo.mp4"
      ).valid
    ).toBe(true);
    expect(
      validateDownloadMediaUrl("https://video.xx.fbcdn.net/v/t42/demo.mp4").valid
    ).toBe(true);
    expect(
      validateDownloadMediaUrl("https://v.redd.it/abc123xyz/DASH_720.mp4").valid
    ).toBe(true);
    expect(
      validateDownloadMediaUrl("https://scontent.cdninstagram.com/v/t50/demo.mp4").valid
    ).toBe(true);
    expect(
      validateDownloadMediaUrl("https://evil.example.com/malware.mp4").valid
    ).toBe(false);
    expect(
      validateDownloadMediaUrl("https://127.0.0.1/secret.mp4").valid
    ).toBe(false);
  });

  it("validates processing job creation payloads with Zod", () => {
    const ok = CreateJobRequestSchema.safeParse({
      jobType: "image_convert",
      title: "Convert banner.png to WebP",
      engine: "canvas_browser",
      status: "completed",
      progress: 100,
    });
    expect(ok.success).toBe(true);

    const bad = CreateJobRequestSchema.safeParse({
      jobType: "invalid_type",
      title: "",
      progress: 150,
    });
    expect(bad.success).toBe(false);
  });
});
