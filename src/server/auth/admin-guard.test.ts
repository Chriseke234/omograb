import { describe, expect, it } from "vitest";
import { isAdminEmail } from "@/server/auth/admin-guard";
import { parseUserAgentSummary } from "@/server/analytics/tracker";

describe("Admin Guard & Analytics Telemetry Helpers", () => {
  it("recognizes configured owner email as admin and rejects regular users", () => {
    expect(isAdminEmail("ekechristopher56@gmail.com")).toBe(true);
    expect(isAdminEmail("EKECHRISTOPHER56@GMAIL.COM")).toBe(true);
    expect(isAdminEmail("random.user@example.com")).toBe(false);
    expect(isAdminEmail("")).toBe(false);
    expect(isAdminEmail(null)).toBe(false);
  });

  it("classifies newer Apple iOS and Google Android User-Agents accurately", () => {
    expect(
      parseUserAgentSummary(
        "Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1"
      )
    ).toEqual({
      deviceType: "mobile",
      osFamily: "Apple iOS",
      browser: "Safari",
    });

    expect(
      parseUserAgentSummary(
        "Mozilla/5.0 (Linux; Android 15; Pixel 9 Pro) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36"
      )
    ).toEqual({
      deviceType: "mobile",
      osFamily: "Google Android",
      browser: "Chrome",
    });
  });
});
