import { z } from "zod";

export const brokenReportSchema = z.object({
  releaseId: z.number().int().positive(),
  reason: z.enum([
    "broken_download_link",
    "wrong_device_codename",
    "fake_official_claim",
    "malware_suspicion",
    "other",
  ]),
  reporterNote: z.string().max(1000).optional(),
});

export const buildVoteSchema = z.object({
  releaseId: z.number().int().positive(),
  verdict: z.enum(["boots", "daily", "bugs", "bootloop"]),
});

export const userSubmissionSchema = z.object({
  submissionType: z.enum(["rom", "source", "screenshots"]),
  deviceCodename: z.string().min(2).max(64).trim(),
  romName: z.string().max(120).trim().optional(),
  url: z.string().url().max(500),
  notes: z.string().max(1500).optional(),
});

export const subscriptionSchema = z.object({
  type: z.enum(["email", "web_push"]),
  email: z.string().email().optional(),
  pushSubscription: z.record(z.unknown()).optional(),
  deviceId: z.number().int().positive().nullable().optional(),
  romProjectId: z.number().int().positive().nullable().optional(),
  notifyNewRelease: z.boolean().default(true),
  notifyUpdates: z.boolean().default(true),
});

export const adminDeviceSchema = z.object({
  brandId: z.number().int().positive(),
  name: z.string().min(2).max(120),
  codename: z.string().min(2).max(64).toLowerCase(),
  aliases: z.array(z.string().min(1).max(64)).default([]),
  unifiedGroupId: z.string().max(120).nullable().optional(),
  soc: z.string().max(120).nullable().optional(),
  displayInfo: z.string().max(120).nullable().optional(),
});

export const adminSourceSchema = z.object({
  type: z.enum([
    "ota_json",
    "github_repo",
    "sourceforge",
    "xda",
    "website",
    "telegram_channel",
    "telegram_group",
  ]),
  name: z.string().min(2).max(160),
  url: z.string().url().max(500),
  externalId: z.string().max(200).nullable().optional(),
  reliabilityScore: z.number().int().min(0).max(100).default(70),
  deviceId: z.number().int().positive().optional(),
});
