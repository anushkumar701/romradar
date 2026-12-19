"use client";

import { ExternalLink } from "lucide-react";

interface ParsedSections {
  tags: string[];
  summary: string[];
  notes: string[];
  credits: string[];
  links: { label: string; url: string }[];
}

function parseChangelogText(raw: string): ParsedSections {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const tags: string[] = [];
  const summary: string[] = [];
  const notes: string[] = [];
  const credits: string[] = [];
  const links: { label: string; url: string }[] = [];
  const seenUrls = new Set<string>();

  let mode: "summary" | "notes" | "credits" = "summary";

  for (const line of lines) {
    // Extract standalone hashtags
    if (/^#[A-Za-z0-9_]+$/.test(line)) {
      tags.push(line);
      continue;
    }

    // Extract "Label (https://...)" patterns from Telegram links
    const linkMatch = line.match(/^(.*?)\s*\((https?:\/\/[^\s)]+)\)$/);
    if (linkMatch) {
      const label = linkMatch[1].replace(/^[▪▪️•\-–—\s]+/, "").trim() || "Link";
      const url = linkMatch[2];
      if (!seenUrls.has(url)) {
        seenUrls.add(url);
        links.push({ label, url });
      }
      continue;
    }

    // Extract bare URLs
    if (/^https?:\/\/\S+$/.test(line)) {
      if (!seenUrls.has(line)) {
        try {
          const parsed = new URL(line);
          seenUrls.add(line);
          links.push({ label: parsed.hostname, url: line });
        } catch {
          // Ignore malformed URLs safely
        }
      }
      continue;
    }

    // Skip standalone bullet markers left over from Telegram formatting
    if (/^[▪▪️•\-–—:]+$/.test(line)) continue;

    const lower = line.toLowerCase();
    if (lower.startsWith("notes") || lower.startsWith("changelog")) {
      mode = "notes";
      const rest = line.replace(/^(notes|changelog)\s*:?\s*/i, "").trim();
      if (rest) notes.push(rest);
      continue;
    }
    if (lower.startsWith("credits")) {
      mode = "credits";
      const rest = line.replace(/^credits\s*:?\s*/i, "").trim();
      if (rest) credits.push(rest);
      continue;
    }

    const cleaned = line.replace(/^[▪▪️•\-*]+\s*/, "").trim();
    if (!cleaned) continue;

    if (mode === "notes") notes.push(cleaned);
    else if (mode === "credits") credits.push(cleaned);
    else summary.push(cleaned);
  }

  return { tags, summary, notes, credits, links };
}

export function ChangelogViewer({ text }: { text: string }) {
  const { tags, summary, notes, credits, links } = parseChangelogText(text);

  return (
    <div className="space-y-4 bg-[#0b0f14] p-4 sm:p-5 rounded-xl border border-slate-800 text-sm">
      {tags.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {tags.map((t, i) => (
            <span
              key={i}
              className="text-[11px] px-2 py-0.5 rounded-md bg-slate-800/80 text-emerald-300 font-mono"
            >
              {t}
            </span>
          ))}
        </div>
      )}

      {summary.length > 0 && (
        <div className="space-y-1.5">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Release Summary
          </h4>
          <div className="space-y-1 text-slate-200">
            {summary.map((line, i) => (
              <p key={i} className="leading-relaxed">
                {line}
              </p>
            ))}
          </div>
        </div>
      )}

      {notes.length > 0 && (
        <div className="space-y-1.5 pt-2 border-t border-slate-800/80">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Changelog &amp; Notes
          </h4>
          <ul className="space-y-1.5 text-slate-200">
            {notes.map((item, i) => (
              <li key={i} className="flex items-start gap-2 leading-relaxed">
                <span className="mt-2 w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {links.length > 0 && (
        <div className="space-y-1.5 pt-2 border-t border-slate-800/80">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Referenced Links
          </h4>
          <div className="flex flex-wrap gap-2">
            {links.slice(0, 8).map((l, i) => (
              <a
                key={i}
                href={l.url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs px-2.5 py-1 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-emerald-300 flex items-center gap-1 transition"
              >
                {l.label}
                <ExternalLink className="w-3 h-3" />
              </a>
            ))}
          </div>
        </div>
      )}

      {credits.length > 0 && (
        <div className="space-y-1 pt-2 border-t border-slate-800/80 text-xs text-slate-400">
          <span className="font-semibold uppercase">Credits: </span>
          <span>{credits.join(" ")}</span>
        </div>
      )}
    </div>
  );
}
