import {
  pgTable,
  serial,
  text,
  integer,
  boolean,
  timestamp,
  jsonb,
  uniqueIndex,
  index,
  pgEnum,
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";

// Enums
export const officialStatusEnum = pgEnum("official_status", [
  "official",
  "unofficial",
  "unknown",
]);

export const lifecycleStatusEnum = pgEnum("lifecycle_status", [
  "active",
  "discontinued",
  "unmaintained",
  "unknown",
]);

export const romVariantEnum = pgEnum("rom_variant", [
  "vanilla",
  "gapps",
  "both",
  "unknown",
]);

export const verificationStatusEnum = pgEnum("verification_status", [
  "auto_published",
  "pending_review",
  "verified",
  "rejected",
  "held",
  "hidden_dead",
]);

export const sourceTypeEnum = pgEnum("source_type", [
  "ota_json",
  "github_repo",
  "sourceforge",
  "xda",
  "website",
  "telegram_channel",
  "telegram_group",
]);

export const discoveryMethodEnum = pgEnum("discovery_method", [
  "manual",
  "auto_discovered",
  "user_submitted",
]);

export const reportStatusEnum = pgEnum("report_status", [
  "open",
  "resolved",
  "dismissed",
  "confirmed_dead",
  "link_working",
]);

export const submissionStatusEnum = pgEnum("submission_status", [
  "pending",
  "approved",
  "rejected",
]);

export const subscriptionTypeEnum = pgEnum("subscription_type", [
  "email",
  "web_push",
]);

// 1. Brands
export const brands = pgTable("brands", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// 2. Devices
export const devices = pgTable(
  "devices",
  {
    id: serial("id").primaryKey(),
    brandId: integer("brand_id")
      .references(() => brands.id, { onDelete: "cascade" })
      .notNull(),
    name: text("name").notNull(), // e.g., "POCO X4 Pro 5G"
    codename: text("codename").notNull().unique(), // e.g., "veux"
    aliases: jsonb("aliases").$type<string[]>().default([]).notNull(), // e.g., ["peux"]
    marketingNames: jsonb("marketing_names").$type<string[]>().default([]).notNull(),
    preflash: jsonb("preflash").$type<string[]>().default([]).notNull(),
    unifiedGroupId: text("unified_group_id"), // e.g., "veux-peux-unified"
    soc: text("soc"),
    displayInfo: text("display_info"),
    imageUrl: text("image_url"),
    isActive: boolean("is_active").default(true).notNull(),
    lastCheckedAt: timestamp("last_checked_at"),
    lastDiscoveryAt: timestamp("last_discovery_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("devices_brand_idx").on(table.brandId),
    index("devices_codename_idx").on(table.codename),
  ]
);

// 3. ROM Categories
export const categories = pgTable("categories", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  description: text("description"),
});

// 4. ROM Projects
export const romProjects = pgTable("rom_projects", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  logoUrl: text("logo_url"),
  description: text("description"),
  websiteUrl: text("website_url"),
  isActive: boolean("is_active").default(true).notNull(),
  status: text("status").default("active").notNull(), // active | candidate | discontinued | unknown
  telegramUrl: text("telegram_url"),
  otaType: text("ota_type"),
  otaConfig: jsonb("ota_config").$type<Record<string, unknown>>(),
  supportedBrandsOnly: jsonb("supported_brands_only").$type<string[] | null>(),
  tags: jsonb("tags").$type<string[] | null>(),
  lastCheckedAt: timestamp("last_checked_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const romProjectMedia = pgTable(
  "rom_project_media",
  {
    id: serial("id").primaryKey(),
    romProjectId: integer("rom_project_id")
      .references(() => romProjects.id, { onDelete: "cascade" })
      .notNull(),
    url: text("url").notNull(),
    caption: text("caption"),
    sortOrder: integer("sort_order").default(0).notNull(),
  },
  (table) => [index("rom_project_media_proj_idx").on(table.romProjectId)]
);

export const romAliases = pgTable(
  "rom_aliases",
  {
    id: serial("id").primaryKey(),
    romProjectId: integer("rom_project_id")
      .references(() => romProjects.id, { onDelete: "cascade" })
      .notNull(),
    alias: text("alias").notNull(),
    normalized: text("normalized").notNull().unique(),
  },
  (table) => [index("rom_aliases_project_idx").on(table.romProjectId)]
);

export const romProjectCategories = pgTable(
  "rom_project_categories",
  {
    id: serial("id").primaryKey(),
    romProjectId: integer("rom_project_id")
      .references(() => romProjects.id, { onDelete: "cascade" })
      .notNull(),
    categoryId: integer("category_id")
      .references(() => categories.id, { onDelete: "cascade" })
      .notNull(),
  },
  (table) => [
    uniqueIndex("rom_cat_unique_idx").on(table.romProjectId, table.categoryId),
  ]
);

// 5. Maintainers
export const maintainers = pgTable("maintainers", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  telegramHandle: text("telegram_handle"),
  githubUsername: text("github_username"),
  xdaProfile: text("xda_profile"),
  verified: boolean("verified").default(false).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// 6. Device-ROM mapping (status per device)
export const deviceRoms = pgTable(
  "device_roms",
  {
    id: serial("id").primaryKey(),
    deviceId: integer("device_id")
      .references(() => devices.id, { onDelete: "cascade" })
      .notNull(),
    romProjectId: integer("rom_project_id")
      .references(() => romProjects.id, { onDelete: "cascade" })
      .notNull(),
    maintainerId: integer("maintainer_id").references(() => maintainers.id, {
      onDelete: "set null",
    }),
    officialStatus: officialStatusEnum("official_status")
      .default("unknown")
      .notNull(),
    lifecycleStatus: lifecycleStatusEnum("lifecycle_status")
      .default("active")
      .notNull(),
    supportedCodenames: jsonb("supported_codenames")
      .$type<string[]>()
      .default([])
      .notNull(),
    lastVerifiedAt: timestamp("last_verified_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    index("device_roms_device_idx").on(table.deviceId),
    index("device_roms_rom_idx").on(table.romProjectId),
  ]
);

// 7. Releases
export const releases = pgTable(
  "releases",
  {
    id: serial("id").primaryKey(),
    deviceRomId: integer("device_rom_id")
      .references(() => deviceRoms.id, { onDelete: "cascade" })
      .notNull(),
    androidVersion: text("android_version"), // e.g., "14", "15"
    romVersion: text("rom_version"), // e.g., "21.0", "10.9"
    buildDate: text("build_date"), // ISO YYYY-MM-DD when known
    releaseDate: timestamp("release_date").defaultNow().notNull(),
    variant: romVariantEnum("variant").default("unknown").notNull(),
    downloadUrl: text("download_url"),
    sha256: text("sha256"),
    recoveryUrl: text("recovery_url"),
    changelogUrl: text("changelog_url"),
    firmwareReq: text("firmware_req"),
    gappsReq: text("gapps_req"),
    installNotes: text("install_notes"),
    changelog: text("changelog"),
    knownBugs: text("known_bugs"),
    kernelInfo: text("kernel_info"),
    selinuxStatus: text("selinux_status"),
    screenshots: jsonb("screenshots").$type<string[]>().default([]).notNull(),
    screenshotSourceUrl: text("screenshot_source_url"),
    screenshotsResolvedAt: timestamp("screenshots_resolved_at"),
    screenshotFailCount: integer("screenshot_fail_count").default(0).notNull(),
    changelogSource: text("changelog_source").default("none").notNull(),
    fileSize: text("file_size"),
    confidenceScore: integer("confidence_score").default(0).notNull(),
    verificationStatus: verificationStatusEnum("verification_status")
      .default("pending_review")
      .notNull(),
    verificationNotes: text("verification_notes"),
    codenameStatus: text("codename_status").default("unverified").notNull(),
    codenameNote: text("codename_note"),
    linkCheckedAt: timestamp("link_checked_at"),
    linkStatus: text("link_status").default("unknown").notNull(),
    deadStrikes: integer("dead_strikes").default(0).notNull(),
    isLatest: boolean("is_latest").default(true).notNull(),
    lastVerifiedAt: timestamp("last_verified_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    index("releases_device_rom_idx").on(table.deviceRomId),
    index("releases_verification_idx").on(table.verificationStatus),
    index("releases_latest_idx").on(table.isLatest),
  ]
);

// 8. Sources
export const sources = pgTable("sources", {
  id: serial("id").primaryKey(),
  type: sourceTypeEnum("type").notNull(),
  name: text("name").notNull(),
  url: text("url").notNull().unique(),
  externalId: text("external_id"), // e.g. @channel_username or owner/repo
  reliabilityScore: integer("reliability_score").default(70).notNull(),
  discoveryMethod: discoveryMethodEnum("discovery_method")
    .default("manual")
    .notNull(),
  isActive: boolean("is_active").default(true).notNull(),
  isAvailable: boolean("is_available").default(true).notNull(),
  lastCheckedAt: timestamp("last_checked_at"),
  lastMessageId: text("last_message_id"),
  consecutiveFailures: integer("consecutive_failures").default(0).notNull(),
  nextRetryAt: timestamp("next_retry_at"),
  discoveredForDeviceId: integer("discovered_for_device_id").references(
    () => devices.id,
    { onDelete: "set null" }
  ),
  discoveryScore: integer("discovery_score"),
  validatedAt: timestamp("validated_at"),
  validationState: text("validation_state").default("active").notNull(),
  rejectedUntil: timestamp("rejected_until"),
  metadata: jsonb("metadata").$type<Record<string, unknown>>().default({}).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const sourceDevices = pgTable(
  "source_devices",
  {
    id: serial("id").primaryKey(),
    sourceId: integer("source_id")
      .references(() => sources.id, { onDelete: "cascade" })
      .notNull(),
    deviceId: integer("device_id")
      .references(() => devices.id, { onDelete: "cascade" })
      .notNull(),
  },
  (table) => [
    uniqueIndex("source_device_unique_idx").on(table.sourceId, table.deviceId),
  ]
);

// 9. Source Posts (Raw collected posts + edit/delete tracking)
export const sourcePosts = pgTable(
  "source_posts",
  {
    id: serial("id").primaryKey(),
    sourceId: integer("source_id")
      .references(() => sources.id, { onDelete: "cascade" })
      .notNull(),
    releaseId: integer("release_id").references(() => releases.id, {
      onDelete: "set null",
    }),
    externalPostId: text("external_post_id").notNull(),
    postUrl: text("post_url"),
    rawText: text("raw_text").notNull(),
    contentHash: text("content_hash").notNull(),
    announcementType: text("announcement_type").default("unknown").notNull(),
    extractedJson: jsonb("extracted_json").$type<Record<string, unknown>>(),
    isDeleted: boolean("is_deleted").default(false).notNull(),
    lastEditedAt: timestamp("last_edited_at"),
    fetchedAt: timestamp("fetched_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("source_post_unique_idx").on(table.sourceId, table.externalPostId),
    index("source_posts_release_idx").on(table.releaseId),
  ]
);

// 10. Release History
export const releaseHistory = pgTable(
  "release_history",
  {
    id: serial("id").primaryKey(),
    releaseId: integer("release_id")
      .references(() => releases.id, { onDelete: "cascade" })
      .notNull(),
    changeType: text("change_type").notNull(), // created, edited, link_changed, source_deleted, discontinued, admin_override
    diffSummary: jsonb("diff_summary").$type<Record<string, unknown>>().default({}).notNull(),
    actor: text("actor").default("system").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [index("release_history_rel_idx").on(table.releaseId)]
);

// 11. Broken Link Reports
export const brokenLinkReports = pgTable("broken_link_reports", {
  id: serial("id").primaryKey(),
  releaseId: integer("release_id")
    .references(() => releases.id, { onDelete: "cascade" })
    .notNull(),
  reason: text("reason").notNull(),
  reporterNote: text("reporter_note"),
  status: reportStatusEnum("status").default("open").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// 12. User Submissions (New ROMs or Sources)
export const userSubmissions = pgTable("user_submissions", {
  id: serial("id").primaryKey(),
  submissionType: text("submission_type").notNull(), // "rom" | "source"
  deviceCodename: text("device_codename").notNull(),
  romName: text("rom_name"),
  url: text("url").notNull(),
  notes: text("notes"),
  status: submissionStatusEnum("status").default("pending").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// 13. Subscriptions (Email + Browser Web Push)
export const subscriptions = pgTable("subscriptions", {
  id: serial("id").primaryKey(),
  type: subscriptionTypeEnum("type").notNull(),
  email: text("email"),
  pushSubscription: jsonb("push_subscription").$type<Record<string, unknown>>(),
  deviceId: integer("device_id").references(() => devices.id, {
    onDelete: "cascade",
  }),
  romProjectId: integer("rom_project_id").references(() => romProjects.id, {
    onDelete: "cascade",
  }),
  notifyNewRelease: boolean("notify_new_release").default(true).notNull(),
  notifyUpdates: boolean("notify_updates").default(true).notNull(),
  unsubscribeToken: text("unsubscribe_token").notNull().unique(),
  confirmToken: text("confirm_token").unique(),
  confirmedAt: timestamp("confirmed_at"),
  isActive: boolean("is_active").default(true).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

// 14. Automation Logs
export const automationLogs = pgTable(
  "automation_logs",
  {
    id: serial("id").primaryKey(),
    runId: text("run_id").notNull(),
    stage: text("stage").notNull(), // collect, prefilter, ai_extract, deduplicate, verify, publish, notify
    level: text("level").default("info").notNull(), // info, warn, error
    sourceId: integer("source_id").references(() => sources.id, {
      onDelete: "set null",
    }),
    message: text("message").notNull(),
    details: jsonb("details").$type<Record<string, unknown>>().default({}).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [index("automation_logs_run_idx").on(table.runId)]
);

// 16. Postgres-backed Rate Limits (sliding window)
export const rateLimits = pgTable("rate_limits", {
  id: serial("id").primaryKey(),
  keyHash: text("key_hash").notNull().unique(),
  windowStart: timestamp("window_start").defaultNow().notNull(),
  count: integer("count").default(1).notNull(),
  expiresAt: timestamp("expires_at").notNull(),
});

// Relations
export const brandsRelations = relations(brands, ({ many }) => ({
  devices: many(devices),
}));

export const devicesRelations = relations(devices, ({ one, many }) => ({
  brand: one(brands, { fields: [devices.brandId], references: [brands.id] }),
  deviceRoms: many(deviceRoms),
}));

export const romProjectsRelations = relations(romProjects, ({ many }) => ({
  categories: many(romProjectCategories),
  deviceRoms: many(deviceRoms),
}));

export const romProjectCategoriesRelations = relations(
  romProjectCategories,
  ({ one }) => ({
    romProject: one(romProjects, {
      fields: [romProjectCategories.romProjectId],
      references: [romProjects.id],
    }),
    category: one(categories, {
      fields: [romProjectCategories.categoryId],
      references: [categories.id],
    }),
  })
);

export const deviceRomsRelations = relations(deviceRoms, ({ one, many }) => ({
  device: one(devices, {
    fields: [deviceRoms.deviceId],
    references: [devices.id],
  }),
  romProject: one(romProjects, {
    fields: [deviceRoms.romProjectId],
    references: [romProjects.id],
  }),
  maintainer: one(maintainers, {
    fields: [deviceRoms.maintainerId],
    references: [maintainers.id],
  }),
  releases: many(releases),
}));

export const releasesRelations = relations(releases, ({ one, many }) => ({
  deviceRom: one(deviceRoms, {
    fields: [releases.deviceRomId],
    references: [deviceRoms.id],
  }),
  sourcePosts: many(sourcePosts),
  history: many(releaseHistory),
  reports: many(brokenLinkReports),
}));

export const sourcePostsRelations = relations(sourcePosts, ({ one }) => ({
  source: one(sources, {
    fields: [sourcePosts.sourceId],
    references: [sources.id],
  }),
  release: one(releases, {
    fields: [sourcePosts.releaseId],
    references: [releases.id],
  }),
}));

export const workItems = pgTable(
  "work_items",
  {
    id: serial("id").primaryKey(),
    kind: text("kind").notNull(),
    targetType: text("target_type").notNull(),
    targetId: integer("target_id").notNull(),
    priority: integer("priority").default(0).notNull(),
    state: text("state").default("pending").notNull(),
    attempts: integer("attempts").default(0).notNull(),
    nextRunAt: timestamp("next_run_at").defaultNow().notNull(),
    claimedBy: text("claimed_by"),
    leaseExpiresAt: timestamp("lease_expires_at"),
    durationMs: integer("duration_ms"),
    lastResult: jsonb("last_result").$type<Record<string, unknown>>().default({}).notNull(),
    lastError: text("last_error"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    index("work_items_sched_idx").on(table.state, table.nextRunAt, table.priority),
  ]
);

export const fieldProvenance = pgTable(
  "field_provenance",
  {
    id: serial("id").primaryKey(),
    entityType: text("entity_type").notNull(),
    entityId: integer("entity_id").notNull(),
    field: text("field").notNull(),
    value: jsonb("value").notNull(),
    sourceUrl: text("source_url").notNull(),
    sourceType: text("source_type").notNull(),
    fetchedAt: timestamp("fetched_at").defaultNow().notNull(),
    confidence: integer("confidence").default(80).notNull(),
    evidenceHash: text("evidence_hash").notNull(),
    status: text("status").default("active").notNull(),
  },
  (table) => [
    index("field_provenance_entity_idx").on(
      table.entityType,
      table.entityId,
      table.field,
      table.status
    ),
  ]
);
