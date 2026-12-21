import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import { desc, inArray } from "drizzle-orm";
import "./globals.css";
import { Navbar } from "@/components/Navbar";
import { db } from "@/db";
import { automationLogs } from "@/db/schema";

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
});

const siteUrl = (
  process.env.NEXT_PUBLIC_SITE_URL || "https://romradar.vercel.app"
).replace(/\/$/, "");

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "ROMRadar — Android Custom ROM Discovery Platform",
  description:
    "Discover verified custom ROMs, recovery images, firmware requirements, and release history for Android devices.",
  alternates: {
    canonical: "./",
  },
  openGraph: {
    title: "ROMRadar — Android Custom ROM Discovery Platform",
    description:
      "Discover verified custom ROMs, recovery images, firmware requirements, and release history for Android devices.",
    type: "website",
    siteName: "ROMRadar",
  },
  robots: {
    index: true,
    follow: true,
  },
  manifest: "/manifest.json",
};

async function getDataRefreshedLabel(): Promise<string> {
  try {
    const [row] = await db
      .select({ createdAt: automationLogs.createdAt })
      .from(automationLogs)
      .where(inArray(automationLogs.stage, ["heartbeat", "publish"]))
      .orderBy(desc(automationLogs.createdAt))
      .limit(1);
    if (!row?.createdAt) return "Data refreshed recently";
    const hours = Math.max(
      0,
      Math.floor((Date.now() - new Date(row.createdAt).getTime()) / 3600000)
    );
    if (hours === 0) return "Data refreshed <1 hour ago";
    return `Data refreshed ${hours} hour${hours === 1 ? "" : "s"} ago`;
  } catch {
    return "Data refreshed recently";
  }
}

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const refreshedLabel = await getDataRefreshedLabel();

  return (
    <html lang="en" className={inter.className} suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var t=localStorage.getItem('romradar_theme');if(t==='light'||t==='dark'){document.documentElement.dataset.theme=t;}}catch(e){}`,
          }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "WebSite",
              name: "ROMRadar",
              url: siteUrl,
              potentialAction: {
                "@type": "SearchAction",
                target: `${siteUrl}/roms?q={search_term_string}`,
                "query-input": "required name=search_term_string",
              },
            }),
          }}
        />
      </head>
      <body className="min-h-screen flex flex-col bg-[var(--bg)] text-[var(--text)]">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:px-4 focus:py-2 focus:rounded-lg focus:bg-[var(--accent)] focus:text-[var(--accent-fg)] focus:font-semibold"
        >
          Skip to main content
        </a>
        <Navbar />
        <main id="main-content" className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          {children}
        </main>
        <Analytics />
        <footer className="border-t border-[var(--border)] bg-[var(--surface)] py-8 mt-16">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-sm text-[var(--text-muted)]">
            <div className="space-y-1">
              <div>
                <span className="font-semibold text-[var(--accent-text)]">ROMRadar</span> — {refreshedLabel}.
              </div>
              <div className="text-xs">
                ROMRadar never hosts or mirrors ROM ZIPs; all links point to original maintainer sources.
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-4 text-xs font-medium">
              <a href="/guides/flash-a-rom" className="min-h-[44px] inline-flex items-center hover:text-[var(--accent-text)] transition-colors">
                Guides
              </a>
              <a href="/devices" className="min-h-[44px] inline-flex items-center hover:text-[var(--accent-text)] transition-colors">
                Devices &amp; RSS
              </a>
              <a
                href="https://github.com/anushkumar701/romradar"
                target="_blank"
                rel="noreferrer"
                className="min-h-[44px] inline-flex items-center hover:text-[var(--accent-text)] transition-colors"
              >
                GitHub
              </a>
              <a href="/submit" className="min-h-[44px] inline-flex items-center hover:text-[var(--accent-text)] transition-colors">
                Submit
              </a>
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
