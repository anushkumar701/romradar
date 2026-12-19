import Link from "next/link";
import { AlertTriangle } from "lucide-react";

export const metadata = {
  title: "How to Install Custom Recovery — ROMRadar Guide",
  description: "General steps for booting or flashing a custom recovery before installing a custom ROM.",
};

export default function InstallRecoveryGuidePage() {
  return (
    <article className="max-w-3xl mx-auto space-y-6">
      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-[var(--accent-text)]">
          Flashing Guide
        </p>
        <h1 className="text-3xl font-bold text-[var(--text)]">Install Custom Recovery</h1>
      </div>

      <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 flex items-start gap-3 text-sm text-amber-900 dark:text-amber-200">
        <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
        <div>
          <strong>Warning:</strong> Flashing recovery or ROMs wipes data and can brick your device if you use an image meant for a different codename. Always use the exact recovery recommended by the ROM maintainer.
        </div>
      </div>

      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-4 text-sm text-[var(--text)]">
        <h2 className="text-lg font-bold">General Steps</h2>
        <ol className="list-decimal pl-5 space-y-2 text-[var(--text-muted)]">
          <li>Download the exact recovery image (e.g. Lineage Recovery, OrangeFox, or TWRP) linked by the ROM maintainer for your exact device codename.</li>
          <li>Install Android Platform Tools (<code>adb</code> and <code>fastboot</code>) on your computer.</li>
          <li>Reboot your phone into Fastboot / Bootloader mode and connect via a reliable USB cable.</li>
          <li>Follow the ROM maintainer&apos;s exact fastboot command (varies by A/B vs non-A/B partition layout, such as flashing <code>boot</code>, <code>vendor_boot</code>, or <code>recovery</code>).</li>
        </ol>
        <div className="pt-4 border-t border-[var(--border)] flex flex-wrap gap-4 text-xs font-semibold">
          <Link href="/guides/flash-a-rom" className="min-h-[44px] inline-flex items-center text-[var(--accent-text)] hover:underline">
            Next: Flash a Custom ROM →
          </Link>
        </div>
      </div>
    </article>
  );
}
