import Link from "next/link";
import { AlertTriangle } from "lucide-react";

export const metadata = {
  title: "How to Unlock Your Bootloader — ROMRadar Guide",
  description: "General overview of unlocking an Android bootloader safely before flashing custom ROMs.",
};

export default function UnlockBootloaderGuidePage() {
  return (
    <article className="max-w-3xl mx-auto space-y-6">
      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-[var(--accent-text)]">
          Flashing Guide
        </p>
        <h1 className="text-3xl font-bold text-[var(--text)]">Unlock Your Bootloader</h1>
      </div>

      <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 flex items-start gap-3 text-sm text-amber-900 dark:text-amber-200">
        <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
        <div>
          <strong>Warning:</strong> Unlocking the bootloader factory-resets your phone, wipes all internal data, and can brick your device if interrupted or done with mismatched files. Always back up first and follow your device manufacturer&apos;s official instructions.
        </div>
      </div>

      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-4 text-sm text-[var(--text)]">
        <h2 className="text-lg font-bold">General Steps</h2>
        <ol className="list-decimal pl-5 space-y-2 text-[var(--text-muted)]">
          <li>Back up all photos, messages, 2FA codes, and important files to a computer or cloud storage.</li>
          <li>Enable <strong>Developer Options</strong> on your phone and turn on <strong>OEM Unlocking</strong> and <strong>USB Debugging</strong>.</li>
          <li>Follow your specific brand&apos;s official unlock process (for example, Xiaomi/POCO Mi Unlock Tool or standard <code>fastboot flashing unlock</code> on Pixel/OnePlus/Nothing/Motorola devices where supported).</li>
          <li>Verify your exact device codename before downloading any files.</li>
        </ol>
        <div className="pt-4 border-t border-[var(--border)] flex flex-wrap gap-4 text-xs font-semibold">
          <Link href="/guides/install-recovery" className="min-h-[44px] inline-flex items-center text-[var(--accent-text)] hover:underline">
            Next: Install Custom Recovery →
          </Link>
        </div>
      </div>
    </article>
  );
}
