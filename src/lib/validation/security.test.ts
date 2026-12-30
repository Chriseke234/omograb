import { describe, expect, it } from "vitest";
import {
  CreateJobRequestSchema,
  validateAuthorisedMediaUrl,
} from "@/lib/validation/security";

describe("SSRF & Authorised Media URL Validator", () => {
  it("allows official HTTPS YouTube, Vimeo, and Unsplash URLs", () => {
    expect(
      validateAuthorisedMediaUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ")
    ).toMatchObject({ valid: true, provider: "youtube" });

    expect(
      validateAuthorisedMediaUrl("https://vimeo.com/76979871")
    ).toMatchObject({ valid: true, provider: "vimeo" });

    expect(
      validateAuthorisedMediaUrl("https://images.unsplash.com/photo-1518770660439-4636190af475")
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
    expect(validateAuthorisedMediaUrl("https://169.254.169.254/latest").valid).toBe(
      false
    );
    expect(validateAuthorisedMediaUrl("https://evil.example.com/file.mp4").valid).toBe(
      false
    );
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
