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
    { name: "Samsung", slug: "samsung" },
    { name: "Nothing", slug: "nothing" },
    { name: "Realme", slug: "realme" },
    { name: "Motorola", slug: "motorola" },
  ];

  for (const b of brandData) {
    await db.insert(brands).values(b).onConflictDoNothing({ target: brands.slug });
  }
  const allBrands = await db.select().from(brands);
  const brandMap = Object.fromEntries(allBrands.map((b) => [b.slug, b.id]));

  // 2. Devices (Launch device veux/peux + multi-brand expansion)
  const deviceSeeds = [
    {
      brandId: brandMap["poco"],
      name: "POCO X4 Pro 5G",
      codename: "veux",
      aliases: ["peux"],
      unifiedGroupId: "veux-peux-unified",
      soc: "Qualcomm Snapdragon 695 5G (SM6375)",
      displayInfo: '6.67" FHD+ 120Hz AMOLED',
    },
    {
      brandId: brandMap["poco"],
      name: "POCO X5 5G",
      codename: "moonstone",
      aliases: ["stone"],
      unifiedGroupId: "moonstone-stone-unified",
      soc: "Qualcomm Snapdragon 695 5G",
      displayInfo: '6.67" FHD+ 120Hz AMOLED',
    },
    {
      brandId: brandMap["poco"],
      name: "POCO F5",
      codename: "marble",
      aliases: [],
      soc: "Qualcomm Snapdragon 7+ Gen 2",
      displayInfo: '6.67" FHD+ 120Hz AMOLED',
    },
    {
      brandId: brandMap["redmi"],
      name: "Redmi Note 12 5G",
      codename: "sunstone",
      aliases: [],
      soc: "Qualcomm Snapdragon 4 Gen 1",
      displayInfo: '6.67" FHD+ 120Hz AMOLED',
    },
    {
      brandId: brandMap["redmi"],
      name: "Redmi Note 11",
      codename: "spes",
      aliases: ["spesn"],
      unifiedGroupId: "spes-spesn-unified",
      soc: "Qualcomm Snapdragon 680",
      displayInfo: '6.43" FHD+ 90Hz AMOLED',
    },
    {
      brandId: brandMap["xiaomi"],
      name: "Xiaomi 13",
      codename: "fuxi",
      aliases: [],
      soc: "Qualcomm Snapdragon 8 Gen 2",
      displayInfo: '6.36" FHD+ 120Hz OLED',
    },
    {
      brandId: brandMap["oneplus"],
      name: "OnePlus 11",
      codename: "salami",
      aliases: [],
      soc: "Qualcomm Snapdragon 8 Gen 2",
      displayInfo: '6.7" QHD+ 120Hz LTPO3 AMOLED',
    },
    {
      brandId: brandMap["oneplus"],
      name: "OnePlus 9 Pro",
      codename: "lemonadep",
      aliases: [],
      soc: "Qualcomm Snapdragon 888",
      displayInfo: '6.7" QHD+ 120Hz LTPO AMOLED',
    },
    {
      brandId: brandMap["google-pixel"],
      name: "Pixel 8",
      codename: "shiba",
      aliases: [],
      soc: "Google Tensor G3",
      displayInfo: '6.2" FHD+ 120Hz OLED',
    },
    {
      brandId: brandMap["google-pixel"],
      name: "Pixel 7",
      codename: "panther",
      aliases: [],
      soc: "Google Tensor G2",
      displayInfo: '6.3" FHD+ 90Hz OLED',
    },
    {
      brandId: brandMap["samsung"],
      name: "Galaxy A52s 5G",
      codename: "a52sxq",
      aliases: [],
      soc: "Qualcomm Snapdragon 778G 5G",
      displayInfo: '6.5" FHD+ 120Hz Super AMOLED',
    },
    {
      brandId: brandMap["nothing"],
      name: "Nothing Phone (1)",
      codename: "spacewar",
      aliases: [],
      soc: "Qualcomm Snapdragon 778G+",
      displayInfo: '6.55" FHD+ 120Hz OLED',
    },
    {
      brandId: brandMap["nothing"],
      name: "Nothing Phone (2)",
      codename: "pong",
      aliases: [],
      soc: "Qualcomm Snapdragon 8+ Gen 1",
      displayInfo: '6.7" FHD+ 120Hz LTPO OLED',
    },
    {
      brandId: brandMap["realme"],
      name: "Realme GT Neo 2",
      codename: "bitra",
      aliases: [],
      soc: "Qualcomm Snapdragon 870",
      displayInfo: '6.62" FHD+ 120Hz AMOLED',
    },
    {
      brandId: brandMap["motorola"],
      name: "Moto Edge 30",
      codename: "dubai",
      aliases: [],
      soc: "Qualcomm Snapdragon 778G+",
      displayInfo: '6.5" FHD+ 144Hz pOLED',
    },
  ];

  for (const d of deviceSeeds) {
    await db
      .insert(devices)
      .values({ ...d, isActive: true })
      .onConflictDoUpdate({
        target: devices.codename,
        set: { aliases: d.aliases, unifiedGroupId: d.unifiedGroupId ?? null },
      });
  }

  const allDevices = await db.select().from(devices);
  const deviceMap = Object.fromEntries(allDevices.map((d) => [d.codename, d]));
  const veux = deviceMap["veux"];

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

  // 5b. Verified official OTA, SourceForge & Telegram sources for all other devices
  const multiDeviceSources: Array<{
    codename: string;
    type: "ota_json" | "sourceforge" | "telegram_channel";
    name: string;
    url: string;
    externalId: string;
    reliabilityScore: number;
  }> = [
    // POCO X5 5G (moonstone / stone)
    { codename: "moonstone", type: "ota_json", name: "crDroid Official OTA 14 (stone/moonstone)", url: "https://raw.githubusercontent.com/crdroidandroid/android_vendor_crDroidOTA/14.0/stone.json", externalId: "crdroid-14-stone", reliabilityScore: 98 },
    { codename: "moonstone", type: "ota_json", name: "crDroid Official OTA 15 (stone/moonstone)", url: "https://raw.githubusercontent.com/crdroidandroid/android_vendor_crDroidOTA/15.0/stone.json", externalId: "crdroid-15-stone", reliabilityScore: 98 },
    { codename: "moonstone", type: "ota_json", name: "Evolution X Official OTA (stone/moonstone)", url: "https://raw.githubusercontent.com/Evolution-X/OTA/udc/builds/stone.json", externalId: "evox-udc-stone", reliabilityScore: 98 },
    { codename: "moonstone", type: "sourceforge", name: "SourceForge — PixelOS (stone/moonstone)", url: "https://sourceforge.net/projects/pixelos-stone/rss", externalId: "pixelos-stone", reliabilityScore: 90 },

    // POCO F5 (marble)
    { codename: "marble", type: "ota_json", name: "LineageOS Official API v2 (marble)", url: "https://download.lineageos.org/api/v2/devices/marble/builds", externalId: "lineageos-v2-marble", reliabilityScore: 99 },
    { codename: "marble", type: "ota_json", name: "crDroid Official OTA 15 (marble)", url: "https://raw.githubusercontent.com/crdroidandroid/android_vendor_crDroidOTA/15.0/marble.json", externalId: "crdroid-15-marble", reliabilityScore: 98 },
    { codename: "marble", type: "ota_json", name: "Evolution X Official OTA (marble)", url: "https://raw.githubusercontent.com/Evolution-X/OTA/vic/builds/marble.json", externalId: "evox-vic-marble", reliabilityScore: 98 },

    // Redmi Note 12 5G (sunstone)
    { codename: "sunstone", type: "ota_json", name: "LineageOS Official API v2 (sunstone)", url: "https://download.lineageos.org/api/v2/devices/sunstone/builds", externalId: "lineageos-v2-sunstone", reliabilityScore: 99 },

    // Redmi Note 11 (spes)
    { codename: "spes", type: "ota_json", name: "crDroid Official OTA 14 (spes)", url: "https://raw.githubusercontent.com/crdroidandroid/android_vendor_crDroidOTA/14.0/spes.json", externalId: "crdroid-14-spes", reliabilityScore: 98 },
    { codename: "spes", type: "ota_json", name: "crDroid Official OTA 15 (spes)", url: "https://raw.githubusercontent.com/crdroidandroid/android_vendor_crDroidOTA/15.0/spes.json", externalId: "crdroid-15-spes", reliabilityScore: 98 },
    { codename: "spes", type: "ota_json", name: "Evolution X Official OTA (spes)", url: "https://raw.githubusercontent.com/Evolution-X/OTA/vic/builds/spes.json", externalId: "evox-vic-spes", reliabilityScore: 98 },

    // Xiaomi 13 (fuxi)
    { codename: "fuxi", type: "ota_json", name: "LineageOS Official API v2 (fuxi)", url: "https://download.lineageos.org/api/v2/devices/fuxi/builds", externalId: "lineageos-v2-fuxi", reliabilityScore: 99 },
    { codename: "fuxi", type: "ota_json", name: "crDroid Official OTA 15 (fuxi)", url: "https://raw.githubusercontent.com/crdroidandroid/android_vendor_crDroidOTA/15.0/fuxi.json", externalId: "crdroid-15-fuxi", reliabilityScore: 98 },

    // OnePlus 11 (salami)
    { codename: "salami", type: "ota_json", name: "LineageOS Official API v2 (salami)", url: "https://download.lineageos.org/api/v2/devices/salami/builds", externalId: "lineageos-v2-salami", reliabilityScore: 99 },
    { codename: "salami", type: "ota_json", name: "crDroid Official OTA 15 (salami)", url: "https://raw.githubusercontent.com/crdroidandroid/android_vendor_crDroidOTA/15.0/salami.json", externalId: "crdroid-15-salami", reliabilityScore: 98 },
    { codename: "salami", type: "ota_json", name: "Evolution X Official OTA (salami)", url: "https://raw.githubusercontent.com/Evolution-X/OTA/udc/builds/salami.json", externalId: "evox-udc-salami", reliabilityScore: 98 },

    // OnePlus 9 Pro (lemonadep)
    { codename: "lemonadep", type: "ota_json", name: "LineageOS Official API v2 (lemonadep)", url: "https://download.lineageos.org/api/v2/devices/lemonadep/builds", externalId: "lineageos-v2-lemonadep", reliabilityScore: 99 },
    { codename: "lemonadep", type: "ota_json", name: "crDroid Official OTA 15 (lemonadep)", url: "https://raw.githubusercontent.com/crdroidandroid/android_vendor_crDroidOTA/15.0/lemonadep.json", externalId: "crdroid-15-lemonadep", reliabilityScore: 98 },

    // Google Pixel 8 (shiba)
    { codename: "shiba", type: "ota_json", name: "LineageOS Official API v2 (shiba)", url: "https://download.lineageos.org/api/v2/devices/shiba/builds", externalId: "lineageos-v2-shiba", reliabilityScore: 99 },
    { codename: "shiba", type: "ota_json", name: "crDroid Official OTA 15 (shiba)", url: "https://raw.githubusercontent.com/crdroidandroid/android_vendor_crDroidOTA/15.0/shiba.json", externalId: "crdroid-15-shiba", reliabilityScore: 98 },
    { codename: "shiba", type: "ota_json", name: "Evolution X Official OTA (shiba)", url: "https://raw.githubusercontent.com/Evolution-X/OTA/vic/builds/shiba.json", externalId: "evox-vic-shiba", reliabilityScore: 98 },

    // Google Pixel 7 (panther)
    { codename: "panther", type: "ota_json", name: "LineageOS Official API v2 (panther)", url: "https://download.lineageos.org/api/v2/devices/panther/builds", externalId: "lineageos-v2-panther", reliabilityScore: 99 },
    { codename: "panther", type: "ota_json", name: "crDroid Official OTA 15 (panther)", url: "https://raw.githubusercontent.com/crdroidandroid/android_vendor_crDroidOTA/15.0/panther.json", externalId: "crdroid-15-panther", reliabilityScore: 98 },
    { codename: "panther", type: "ota_json", name: "Evolution X Official OTA (panther)", url: "https://raw.githubusercontent.com/Evolution-X/OTA/vic/builds/panther.json", externalId: "evox-vic-panther", reliabilityScore: 98 },

    // Samsung Galaxy A52s 5G (a52sxq)
    { codename: "a52sxq", type: "ota_json", name: "LineageOS Official API v2 (a52sxq)", url: "https://download.lineageos.org/api/v2/devices/a52sxq/builds", externalId: "lineageos-v2-a52sxq", reliabilityScore: 99 },
    { codename: "a52sxq", type: "ota_json", name: "crDroid Official OTA 15 (a52sxq)", url: "https://raw.githubusercontent.com/crdroidandroid/android_vendor_crDroidOTA/15.0/a52sxq.json", externalId: "crdroid-15-a52sxq", reliabilityScore: 98 },

    // Nothing Phone (1) (spacewar)
    { codename: "spacewar", type: "sourceforge", name: "SourceForge — crDroid (spacewar)", url: "https://sourceforge.net/projects/crdroid/rss?path=/spacewar", externalId: "crdroid/spacewar", reliabilityScore: 95 },
    { codename: "spacewar", type: "sourceforge", name: "SourceForge — DerpFest (spacewar)", url: "https://sourceforge.net/projects/derpfest/rss?path=/spacewar", externalId: "derpfest/spacewar", reliabilityScore: 90 },
    { codename: "spacewar", type: "sourceforge", name: "SourceForge — VoltageOS (spacewar)", url: "https://sourceforge.net/projects/voltage-os/rss?path=/spacewar", externalId: "voltage-os/spacewar", reliabilityScore: 92 },
    { codename: "spacewar", type: "sourceforge", name: "SourceForge — AlphaDroid (spacewar)", url: "https://sourceforge.net/projects/alphadroid-project/rss?path=/spacewar", externalId: "alphadroid-project/spacewar", reliabilityScore: 90 },

    // Nothing Phone (2) (pong)
    { codename: "pong", type: "sourceforge", name: "SourceForge — Evolution X (pong)", url: "https://sourceforge.net/projects/evolution-x/rss?path=/pong", externalId: "evolution-x/pong", reliabilityScore: 92 },
    { codename: "pong", type: "sourceforge", name: "SourceForge — crDroid (pong)", url: "https://sourceforge.net/projects/crdroid/rss?path=/pong", externalId: "crdroid/pong", reliabilityScore: 95 },
    { codename: "pong", type: "sourceforge", name: "SourceForge — DerpFest (pong)", url: "https://sourceforge.net/projects/derpfest/rss?path=/pong", externalId: "derpfest/pong", reliabilityScore: 90 },
    { codename: "pong", type: "sourceforge", name: "SourceForge — Project Infinity-X (pong)", url: "https://sourceforge.net/projects/infinity-x/rss?path=/pong", externalId: "infinity-x/pong", reliabilityScore: 92 },

    // Realme GT Neo 2 (bitra)
    { codename: "bitra", type: "sourceforge", name: "SourceForge — DerpFest (bitra)", url: "https://sourceforge.net/projects/derpfest/rss?path=/bitra", externalId: "derpfest/bitra", reliabilityScore: 90 },
    { codename: "bitra", type: "sourceforge", name: "SourceForge — AlphaDroid (bitra)", url: "https://sourceforge.net/projects/alphadroid-project/rss?path=/bitra", externalId: "alphadroid-project/bitra", reliabilityScore: 90 },

    // Moto Edge 30 (dubai)
    { codename: "dubai", type: "ota_json", name: "LineageOS Official API v2 (dubai)", url: "https://download.lineageos.org/api/v2/devices/dubai/builds", externalId: "lineageos-v2-dubai", reliabilityScore: 99 },
    { codename: "dubai", type: "ota_json", name: "crDroid Official OTA 15 (dubai)", url: "https://raw.githubusercontent.com/crdroidandroid/android_vendor_crDroidOTA/15.0/dubai.json", externalId: "crdroid-15-dubai", reliabilityScore: 98 },
    { codename: "dubai", type: "ota_json", name: "Evolution X Official OTA (dubai)", url: "https://raw.githubusercontent.com/Evolution-X/OTA/vic/builds/dubai.json", externalId: "evox-vic-dubai", reliabilityScore: 98 },

    // Verified Telegram ROM Update Channels per device
    { codename: "moonstone", type: "telegram_channel", name: "POCO X5 5G Updates (@PocoX5_Updates)", url: "https://t.me/PocoX5_Updates", externalId: "@PocoX5_Updates", reliabilityScore: 85 },
    { codename: "marble", type: "telegram_channel", name: "POCO F5 / Redmi Note 12 Turbo Updates (@RedmiNote12TurboUpdates)", url: "https://t.me/RedmiNote12TurboUpdates", externalId: "@RedmiNote12TurboUpdates", reliabilityScore: 85 },
    { codename: "sunstone", type: "telegram_channel", name: "Redmi Note 12 5G Updates (@sunstone_updates)", url: "https://t.me/sunstone_updates", externalId: "@sunstone_updates", reliabilityScore: 85 },
    { codename: "spes", type: "telegram_channel", name: "Redmi Note 11 Updates (@RedmiNote11_Updates)", url: "https://t.me/RedmiNote11_Updates", externalId: "@RedmiNote11_Updates", reliabilityScore: 85 },
    { codename: "spes", type: "telegram_channel", name: "SM6225 Builds (@spes_updates)", url: "https://t.me/spes_updates", externalId: "@spes_updates", reliabilityScore: 85 },
    { codename: "fuxi", type: "telegram_channel", name: "Xiaomi 13 Updates (@Xiaomi13Updates)", url: "https://t.me/Xiaomi13Updates", externalId: "@Xiaomi13Updates", reliabilityScore: 85 },
    { codename: "fuxi", type: "telegram_channel", name: "Xiaomi 13 Updates (@fuxiupdates)", url: "https://t.me/fuxiupdates", externalId: "@fuxiupdates", reliabilityScore: 85 },
    { codename: "salami", type: "telegram_channel", name: "OnePlus 11 ROM Updates (@OnePlus11Updates)", url: "https://t.me/OnePlus11Updates", externalId: "@OnePlus11Updates", reliabilityScore: 85 },
    { codename: "lemonadep", type: "telegram_channel", name: "OnePlus 9 Pro Updates (@OnePlus9ProUpdates)", url: "https://t.me/OnePlus9ProUpdates", externalId: "@OnePlus9ProUpdates", reliabilityScore: 85 },
    { codename: "shiba", type: "telegram_channel", name: "Google Pixel 8 Updates (@GooglePixel8Updates)", url: "https://t.me/GooglePixel8Updates", externalId: "@GooglePixel8Updates", reliabilityScore: 85 },
    { codename: "panther", type: "telegram_channel", name: "Google Pixel 7 Updates (@GooglePixel7Updates)", url: "https://t.me/GooglePixel7Updates", externalId: "@GooglePixel7Updates", reliabilityScore: 85 },
    { codename: "a52sxq", type: "telegram_channel", name: "Galaxy A52s 5G Updates (@A52sUpdates)", url: "https://t.me/A52sUpdates", externalId: "@A52sUpdates", reliabilityScore: 85 },
    { codename: "spacewar", type: "telegram_channel", name: "Nothing Phone (1) Updates (@NothingPhone1Updates)", url: "https://t.me/NothingPhone1Updates", externalId: "@NothingPhone1Updates", reliabilityScore: 85 },
    { codename: "pong", type: "telegram_channel", name: "Nothing Phone (2) Updates (@NothingPhone2Updates)", url: "https://t.me/NothingPhone2Updates", externalId: "@NothingPhone2Updates", reliabilityScore: 85 },
    { codename: "bitra", type: "telegram_channel", name: "Realme GT Neo 2 Updates (@RealmeGTNeo2_Updates)", url: "https://t.me/RealmeGTNeo2_Updates", externalId: "@RealmeGTNeo2_Updates", reliabilityScore: 85 },
    { codename: "dubai", type: "telegram_channel", name: "Motorola Edge 30 Updates (@MotoEdge30Updates)", url: "https://t.me/MotoEdge30Updates", externalId: "@MotoEdge30Updates", reliabilityScore: 85 },

    // Official Custom ROM Telegram Channels (multi-device)
    { codename: "veux", type: "telegram_channel", name: "Evolution X (Official)", url: "https://t.me/EvolutionXOfficial", externalId: "@EvolutionXOfficial", reliabilityScore: 92 },
    { codename: "veux", type: "telegram_channel", name: "Evolution X - Updates", url: "https://t.me/EvolutionXUpdates", externalId: "@EvolutionXUpdates", reliabilityScore: 92 },
    { codename: "veux", type: "telegram_channel", name: "DerpFest Updates", url: "https://t.me/DerpFestUpdates", externalId: "@DerpFestUpdates", reliabilityScore: 90 },
    { codename: "veux", type: "telegram_channel", name: "AlphaDroid Updates", url: "https://t.me/AlphaDroidUpdates", externalId: "@AlphaDroidUpdates", reliabilityScore: 90 },
    { codename: "veux", type: "telegram_channel", name: "Project Matrixx Official", url: "https://t.me/ProjectMatrixx", externalId: "@ProjectMatrixx", reliabilityScore: 90 },
    { codename: "veux", type: "telegram_channel", name: "CherishOS Official", url: "https://t.me/CherishOS", externalId: "@CherishOS", reliabilityScore: 90 },
    { codename: "veux", type: "telegram_channel", name: "Lunaris AOSP", url: "https://t.me/LunarisAOSP", externalId: "@LunarisAOSP", reliabilityScore: 88 },
    { codename: "veux", type: "telegram_channel", name: "crDroid Android Official", url: "https://t.me/crDroidAndroid", externalId: "@crDroidAndroid", reliabilityScore: 95 },
  ];

  for (const ms of multiDeviceSources) {
    const dev = deviceMap[ms.codename];
    if (!dev) continue;
    await db
      .insert(sources)
      .values({
        type: ms.type,
        name: ms.name,
        url: ms.url,
        externalId: ms.externalId,
        reliabilityScore: ms.reliabilityScore,
        discoveryMethod: "manual",
      })
      .onConflictDoNothing({ target: sources.url });
    const [src] = await db.select().from(sources).where(eq(sources.url, ms.url));
    if (src) {
      await db
        .insert(sourceDevices)
        .values({ sourceId: src.id, deviceId: dev.id })
        .onConflictDoNothing();
    }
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
