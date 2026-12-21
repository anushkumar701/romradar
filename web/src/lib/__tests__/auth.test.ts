import { describe, it, expect } from "vitest";
import {
  createSessionToken,
  verifyAdminCredentials,
  verifySessionToken,
} from "../auth";
import { brokenReportSchema, userSubmissionSchema } from "../validators";

describe("Admin Auth & Validators", () => {
  it("signs and verifies session tokens", () => {
    const token = createSessionToken("admin");
    const verified = verifySessionToken(token);
    expect(verified).toEqual({ username: "admin" });
    expect(verifySessionToken(token + "tampered")).toBeNull();
  });

  it("validates broken link reports and submissions", () => {
    expect(
      brokenReportSchema.safeParse({
        releaseId: 1,
        reason: "broken_download_link",
      }).success
    ).toBe(true);

    expect(
      userSubmissionSchema.safeParse({
        submissionType: "source",
        deviceCodename: "veux",
        url: "https://t.me/veux_updates",
      }).success
    ).toBe(true);
  });

  it("verifies admin credentials safely with trimmed username and env newline", () => {
    const prevUser = process.env.ADMIN_USERNAME;
    const prevPass = process.env.ADMIN_PASSWORD;
    process.env.ADMIN_USERNAME = "admin ";
    process.env.ADMIN_PASSWORD = "TestPassword123\n";
    try {
      expect(verifyAdminCredentials(" Admin ", "TestPassword123")).toBe(true);
      expect(verifyAdminCredentials("admin", "WrongPassword")).toBe(false);
    } finally {
      if (prevUser === undefined) delete process.env.ADMIN_USERNAME;
      else process.env.ADMIN_USERNAME = prevUser;
      if (prevPass === undefined) delete process.env.ADMIN_PASSWORD;
      else process.env.ADMIN_PASSWORD = prevPass;
    }
  });
});
