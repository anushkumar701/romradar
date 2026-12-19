import { describe, it, expect } from "vitest";
import { createSessionToken, verifySessionToken } from "../auth";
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
});
