import { db } from "./index";
import {
  brands,
  devices,
  categories,
  romProjects,
  romProjectCategories,
  maintainers,
  deviceRoms,
  releases,
  sources,
  sourceDevices,
  releaseHistory,
} from "./schema";
import { eq } from "drizzle-orm";

async function seed() {
  console.log("Seeding ROMRadar database...");

  // 1. Brands
  const brandData = [
    { name: "POCO", slug: "poco" },
    { name: "Xiaomi", slug: "xiaomi" },
    { name: "Redmi", slug: "redmi" },
    { name: "OnePlus", slug: "oneplus" },
    { name: "Google Pixel", slug: "google-pixel" },
  ];

  for (const b of brandData) {
    await db.insert(brands).values(b).onConflictDoNothing({ target: brands.slug });
  }
  const [poco] = await db.select().from(brands).where(eq(brands.slug, "poco"));

  // 2. Devices (Initial launch: POCO X4 Pro 5G - veux / peux)
  await db
    .insert(devices)
    .values({
      brandId: poco.id,
      name: "POCO X4 Pro 5G",
      codename: "veux",
      aliases: ["peux"],
      unifiedGroupId: "veux-peux-unified",
      soc: "Qualcomm Snapdragon 695 5G (SM6375)",
      displayInfo: "6.67\" FHD+ 120Hz AMOLED",
      isActive: true,
    })
    .onConflictDoNothing({ target: devices.codename });

  const [veux] = await db
    .select()
    .from(devices)
    .where(eq(devices.codename, "veux"));

  // 3. ROM Categories
  const categoryData = [
    { name: "AOSP-based", slug: "aosp-based", description: "Clean Android Open Source Project builds" },
    { name: "LineageOS-based", slug: "lineageos-based", description: "Built on LineageOS device trees & privacy guard" },
    { name: "Pixel-based", slug: "pixel-based", description: "Google Pixel UI, features, and experience" },
    { name: "MIUI/HyperOS-based", slug: "hyperos-based", description: "Modified MIUI or HyperOS ports & EU builds" },
    { name: "Gaming-focused", slug: "gaming-focused", description: "Tuned for frame stability and thermals" },
    { name: "Privacy-focused", slug: "privacy-focused", description: "De-Googled or hardened security builds" },
    { name: "Lightweight", slug: "lightweight", description: "Minimal bloat, vanilla-friendly builds" },
    { name: "Performance-focused", slug: "performance-focused", description: "Custom kernel & scheduler optimizations" },
  ];

  for (const c of categoryData) {
    await db.insert(categories).values(c).onConflictDoNothing({ target: categories.slug });
  }
  const allCats = await db.select().from(categories);
  const catMap = Object.fromEntries(allCats.map((c) => [c.slug, c.id]));

  // 4. ROM Projects (Real open-source Android ROM projects)
  const romData = [
    {
      name: "LineageOS",
      slug: "lineageos",
      websiteUrl: "https://lineageos.org",
      description: "A free and open-source operating system for various devices, based on the Android mobile platform with emphasis on stability, security, and longevity.",
      cats: ["lineageos-based", "lightweight", "privacy-focused"],
    },
    {
      name: "crDroid",
      slug: "crdroid",
      websiteUrl: "https://crdroid.net",
      description: "Designed to increase performance and reliability over stock Android while bringing extensive customization features.",
      cats: ["lineageos-based", "performance-focused"],
    },
    {
      name: "Evolution X",
      slug: "evolution-x",
      websiteUrl: "https://evolution-x.org",
      description: "A flashable custom ROM that brings a true Google Pixel feel to Android devices with additional customization.",
      cats: ["pixel-based", "aosp-based", "performance-focused"],
    },
    {
      name: "PixelOS",
      slug: "pixelos",
      websiteUrl: "https://pixelos.net",
      description: "An AOSP-based ROM with Google apps included and all Pixel goodies, focused on minimal bloat and stability.",
      cats: ["pixel-based", "aosp-based", "lightweight"],
    },
  ];

  for (const r of romData) {
    await db
      .insert(romProjects)
      .values({
        name: r.name,
        slug: r.slug,
        websiteUrl: r.websiteUrl,
        description: r.description,
      })
      .onConflictDoNothing({ target: romProjects.slug });

    const [proj] = await db
      .select()
      .from(romProjects)
      .where(eq(romProjects.slug, r.slug));

    for (const cSlug of r.cats) {
      if (catMap[cSlug]) {
        await db
          .insert(romProjectCategories)
          .values({ romProjectId: proj.id, categoryId: catMap[cSlug] })
          .onConflictDoNothing();
      }
    }
  }

  // 5. Seed initial sources for POCO X4 Pro 5G (veux / peux)
  // Note: Users/Admins can add exact Telegram channel usernames & GitHub repos via Admin Dashboard
  const initialSources = [
    {
      type: "ota_json" as const,
      name: "crDroid Official OTA (veux)",
      url: "https://raw.githubusercontent.com/crdroidandroid/android_vendor_crDroidOTA/14.0/veux.json",
      externalId: "crdroid-14-veux",
      reliabilityScore: 98,
      discoveryMethod: "manual" as const,
    },
    {
      type: "ota_json" as const,
      name: "Evolution X Official OTA (veux)",
      url: "https://raw.githubusercontent.com/Evolution-X/OTA/udc/builds/veux.json",
      externalId: "evox-udc-veux",
      reliabilityScore: 98,
      discoveryMethod: "manual" as const,
    },
    {
      type: "ota_json" as const,
      name: "LineageOS Official API v2 (veux)",
      url: "https://download.lineageos.org/api/v2/devices/veux/builds",
      externalId: "lineageos-v2-veux",
      reliabilityScore: 99,
      discoveryMethod: "manual" as const,
    },
    {
      type: "website" as const,
      name: "crDroid Official Website — veux (Android 14)",
      url: "https://crdroid.net/veux/10",
      externalId: "crdroid-web-10-veux",
      reliabilityScore: 98,
      discoveryMethod: "manual" as const,
    },
    {
      type: "website" as const,
      name: "crDroid Official Website — veux (Android 15)",
      url: "https://crdroid.net/veux/11",
      externalId: "crdroid-web-11-veux",
      reliabilityScore: 98,
      discoveryMethod: "manual" as const,
    },
    {
      type: "website" as const,
      name: "Evolution X Official Website — veux",
      url: "https://evolution-x.org/devices/veux",
      externalId: "evox-web-veux",
      reliabilityScore: 98,
      discoveryMethod: "manual" as const,
    },
    {
      type: "sourceforge" as const,
      name: "SourceForge — Evolution X (veux)",
      url: "https://sourceforge.net/projects/evolution-x/rss?path=/veux",
      externalId: "evolution-x/veux",
      reliabilityScore: 92,
      discoveryMethod: "manual" as const,
    },
    {
      type: "sourceforge" as const,
      name: "SourceForge — crDroid (veux)",
      url: "https://sourceforge.net/projects/crdroid/rss?path=/veux",
      externalId: "crdroid/veux",
      reliabilityScore: 95,
      discoveryMethod: "manual" as const,
    },
    {
      type: "sourceforge" as const,
      name: "SourceForge — PixelOS (veux)",
      url: "https://sourceforge.net/projects/pixelos-veux/rss",
      externalId: "pixelos-veux",
      reliabilityScore: 90,
      discoveryMethod: "manual" as const,
    },
    {
      type: "sourceforge" as const,
      name: "SourceForge — RisingOS (veux)",
      url: "https://sourceforge.net/projects/risingos-official/rss?path=/veux",
      externalId: "risingos-official/veux",
      reliabilityScore: 90,
      discoveryMethod: "manual" as const,
    },
    {
      type: "sourceforge" as const,
      name: "SourceForge — DerpFest (veux)",
      url: "https://sourceforge.net/projects/derpfest/rss?path=/veux",
      externalId: "derpfest/veux",
      reliabilityScore: 90,
      discoveryMethod: "manual" as const,
    },
    {
      type: "sourceforge" as const,
      name: "SourceForge — VoltageOS (veux)",
      url: "https://sourceforge.net/projects/voltage-os/rss?path=/veux",
      externalId: "voltage-os/veux",
      reliabilityScore: 92,
      discoveryMethod: "manual" as const,
    },
    {
      type: "sourceforge" as const,
      name: "SourceForge — Project Infinity-X (veux)",
      url: "https://sourceforge.net/projects/infinity-x/rss?path=/veux",
      externalId: "infinity-x/veux",
      reliabilityScore: 92,
      discoveryMethod: "manual" as const,
    },
    {
      type: "sourceforge" as const,
      name: "SourceForge — AlphaDroid (veux)",
      url: "https://sourceforge.net/projects/alphadroid-project/rss?path=/veux",
      externalId: "alphadroid-project/veux",
      reliabilityScore: 90,
      discoveryMethod: "manual" as const,
    },
    {
      type: "sourceforge" as const,
      name: "SourceForge — SuperiorOS (veux)",
      url: "https://sourceforge.net/projects/superioros/rss?path=/veux",
      externalId: "superioros/veux",
      reliabilityScore: 90,
      discoveryMethod: "manual" as const,
    },
    {
      type: "sourceforge" as const,
      name: "SourceForge — Project Blaze (veux)",
      url: "https://sourceforge.net/projects/projectblaze/rss?path=/veux",
      externalId: "projectblaze/veux",
      reliabilityScore: 88,
      discoveryMethod: "manual" as const,
    },
    {
      type: "sourceforge" as const,
      name: "SourceForge — Spidey veux Builds",
      url: "https://sourceforge.net/projects/spidey/rss",
      externalId: "spidey",
      reliabilityScore: 85,
      discoveryMethod: "manual" as const,
    },
    {
      type: "telegram_channel" as const,
      name: "POCO X4 Pro 5G Updates (@PocoX4ProUpdates)",
      url: "https://t.me/PocoX4ProUpdates",
      externalId: "@PocoX4ProUpdates",
      reliabilityScore: 85,
      discoveryMethod: "manual" as const,
    },
  ];

  for (const s of initialSources) {
    await db.insert(sources).values(s).onConflictDoNothing({ target: sources.url });
    const [src] = await db.select().from(sources).where(eq(sources.url, s.url));
    await db
      .insert(sourceDevices)
      .values({ sourceId: src.id, deviceId: veux.id })
      .onConflictDoNothing();
  }

  // 6. Seed placeholder verified reference entry for LineageOS on veux (no fabricated checksums or fake zips)
  const [lineage] = await db
    .select()
    .from(romProjects)
    .where(eq(romProjects.slug, "lineageos"));

  const [unknownMaintainer] = await db
    .insert(maintainers)
    .values({
      name: "LineageOS Maintainer Team",
      githubUsername: "LineageOS",
      verified: true,
    })
    .returning();

  const existingDr = await db.select().from(deviceRoms);
  if (existingDr.length === 0 && lineage) {
    const [dr] = await db
      .insert(deviceRoms)
      .values({
        deviceId: veux.id,
        romProjectId: lineage.id,
        maintainerId: unknownMaintainer.id,
        officialStatus: "official",
        lifecycleStatus: "active",
        supportedCodenames: ["veux", "peux"],
        lastVerifiedAt: new Date(),
      })
      .returning();

    const [rel] = await db
      .insert(releases)
      .values({
        deviceRomId: dr.id,
        androidVersion: "14",
        romVersion: "21.0",
        buildDate: null,
        variant: "vanilla",
        downloadUrl: "https://download.lineageos.org/devices/veux/builds",
        recoveryUrl: "https://download.lineageos.org/devices/veux/builds",
        changelogUrl: "https://download.lineageos.org/devices/veux/changes",
        firmwareReq: "Latest HyperOS / MIUI 14 Global Firmware for veux/peux",
        gappsReq: "Optional (MindTheGapps ARM64 for Android 14)",
        installNotes:
          "1. Unlock bootloader.\n2. Flash Lineage Recovery.\n3. Sideload ROM zip via ADB sideload.\n4. Optionally sideload MindTheGapps before rebooting.",
        changelog: "Official LineageOS builds portal for POCO X4 Pro 5G (veux/peux). Automated worker will sync individual dated builds.",
        knownBugs: "Check official LineageOS wiki for device-specific notes.",
        kernelInfo: "LineageOS stock kernel (SM6375)",
        selinuxStatus: "Enforcing",
        confidenceScore: 95,
        verificationStatus: "verified",
        verificationNotes: "Seeded from official LineageOS device portal.",
        isLatest: true,
        lastVerifiedAt: new Date(),
      })
      .returning();

    await db.insert(releaseHistory).values({
      releaseId: rel.id,
      changeType: "created",
      diffSummary: { note: "Initial curated official portal entry for veux/peux" },
      actor: "seed",
    });
  }

  console.log("Database seed complete.");
  process.exit(0);
}

seed().catch((err) => {
  console.error("Seed error:", err);
  process.exit(1);
});
