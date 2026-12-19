import type { Metadata } from "next";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";
import { Navbar } from "@/components/Navbar";
import { CompareFloatingBar } from "@/components/CompareFloatingBar";

export const metadata: Metadata = {
  title: "ROMRadar — Android Custom ROM Discovery Platform",
  description:
    "Discover verified custom ROMs, recovery images, firmware requirements, and release history for Android devices.",
  manifest: "/manifest.json",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen flex flex-col bg-[#0b0f14] text-slate-100 antialiased">
        <Navbar />
        <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          {children}
        </main>
        <CompareFloatingBar />
        <Analytics />
        <footer className="border-t border-slate-800/80 bg-[#0d1218] py-8 mt-16">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-400">
            <div>
              <span className="font-semibold text-emerald-400">ROMRadar</span> — Automated Android Custom ROM Discovery.
              We do not host or mirror ROM ZIP files; all downloads point to original maintainer sources.
            </div>
            <div className="flex items-center gap-4">
              <a href="/submit" className="hover:text-emerald-400 transition">Submit ROM/Source</a>
              <a href="/subscribe" className="hover:text-emerald-400 transition">Alerts</a>
              <a href="/admin" className="hover:text-emerald-400 transition">Admin</a>
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
