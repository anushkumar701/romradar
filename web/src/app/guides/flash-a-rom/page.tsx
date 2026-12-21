import Link from "next/link";
import { AlertTriangle } from "lucide-react";

export const metadata = {
  title: "How to Flash a Custom ROM — ROMRadar Guide",
  description:
    "General step-by-step overview for safely flashing an Android custom ROM using a custom recovery.",
};

export default function FlashARomGuidePage() {
  return (
    <article className="max-w-3xl mx-auto space-y-6">
      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-[var(--accent-text)]">
          Flashing Guide
        </p>
        <h1 className="text-3xl font-bold text-[var(--text)]">Flash a Custom ROM</h1>
      </div>

      <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 flex items-start gap-3 text-sm text-amber-900 dark:text-amber-200">
        <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
        <div>
          <strong>Warning:</strong> Flashing a custom ROM wipes your internal data and can brick your device if you use a build meant for a different codename. Always back up your files and follow the ROM maintainer&apos;s exact instructions.
        </div>
      </div>

      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-4 text-sm text-[var(--text)]">
        <h2 className="text-lg font-bold">General Steps</h2>
        <ol className="list-decimal pl-5 space-y-2 text-[var(--text-muted)]">
          <li>Confirm your phone&apos;s exact codename matches the downloaded ROM ZIP and check any required firmware version noted by the maintainer.</li>
          <li>Back up all important data and make sure your bootloader is unlocked and the recommended recovery is installed.</li>
          <li>Boot into recovery mode. Perform a factory reset / format data if you are clean-flashing from stock or a different ROM.</li>
          <li>Sideload or flash the ROM ZIP (for example via <code>adb sideload rom.zip</code> in recovery).</li>
          <li>If your build is <strong>Vanilla</strong> and you want Google apps, follow the maintainer&apos;s instructions to reboot recovery and flash GApps before first boot.</li>
          <li>Reboot to system. The first boot typically takes several minutes.</li>
        </ol>
        <div className="pt-4 border-t border-[var(--border)] flex flex-wrap gap-4 text-xs font-semibold">
          <Link href="/guides/install-recovery" className="min-h-[44px] inline-flex items-center text-[var(--accent-text)] hover:underline">
            ← Previous: Install Recovery
          </Link>
          <Link href="/guides/gapps" className="min-h-[44px] inline-flex items-center text-[var(--accent-text)] hover:underline">
            Next: GApps Guide →
          </Link>
        </div>
      </div>
    </article>
  );
}
