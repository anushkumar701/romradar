import Link from "next/link";
import { AlertTriangle } from "lucide-react";

export const metadata = {
  title: "GApps vs Vanilla Builds — ROMRadar Guide",
  description: "Understand the difference between GApps-included and Vanilla Android custom ROM builds.",
};

export default function GAppsGuidePage() {
  return (
    <article className="max-w-3xl mx-auto space-y-6">
      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-[var(--accent-text)]">
          Flashing Guide
        </p>
        <h1 className="text-3xl font-bold text-[var(--text)]">GApps vs Vanilla Builds</h1>
      </div>

      <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 flex items-start gap-3 text-sm text-amber-900 dark:text-amber-200">
        <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
        <div>
          <strong>Warning:</strong> Never flash a GApps package on top of a GApps-included ROM, and always match the Android version of GApps to the ROM. Incompatible flashes wipe data or cause bootloops.
        </div>
      </div>

      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-4 text-sm text-[var(--text)]">
        <div className="space-y-2">
          <h2 className="text-lg font-bold">Vanilla</h2>
          <p className="text-[var(--text-muted)]">
            Ships without Google Play Services or Play Store. Ideal if you prefer a de-Googled setup (like F-Droid or microG) or want to choose your own minimal GApps package (such as MindTheGapps or NikGapps).
          </p>
        </div>
        <div className="space-y-2">
          <h2 className="text-lg font-bold">GApps</h2>
          <p className="text-[var(--text-muted)]">
            Google apps and Play Services are already built into the ROM ZIP. Just flash the ROM directly without a separate GApps ZIP.
          </p>
        </div>
        <div className="pt-4 border-t border-[var(--border)] flex flex-wrap gap-4 text-xs font-semibold">
          <Link href="/devices" className="min-h-[44px] inline-flex items-center text-[var(--accent-text)] hover:underline">
            Browse Devices →
          </Link>
        </div>
      </div>
    </article>
  );
}
