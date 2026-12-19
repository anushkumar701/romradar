"use client";

import { ExternalLink } from "lucide-react";

interface ParsedSections {
  tags: string[];
  meta: string[];
  summary: string[];
  notes: string[];
  credits: string[];
  links: { label: string; url: string }[];
}

const NOISE_EXACT = new Set([
  ":",
  "-",
  "|",
  "/",
  "▪",
  "▪️",
  "•",
  "️",
  "home",
  "about",
  "blog",
  "team",
  "merch",
  "menu",
  "follow",
  "by",
  "or",
  "and",
  "link",
  "source",
  "device",
]);

function parseChangelogText(raw: string): ParsedSections {
  const rawLines = raw
    .replace(/\uFE0F/g, "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  // Merge split label lines like "Updated" + ":" + "12/12/'26"
  const lines: string[] = [];
  for (let i = 0; i < rawLines.length; i++) {
    const cur = rawLines[i];
    if (
      /^(Updated|Released|Published|Build Date|Android|Maintainer|Notes|Credits)$/i.test(cur) &&
      i + 1 < rawLines.length
    ) {
      let nextIdx = i + 1;
      if (rawLines[nextIdx] === ":" && nextIdx + 1 < rawLines.length) {
        nextIdx++;
      }
      if (rawLines[nextIdx] && rawLines[nextIdx] !== ":") {
        lines.push(`${cur}: ${rawLines[nextIdx]}`);
        i = nextIdx;
        continue;
      }
    }
    lines.push(cur);
  }

  const tags: string[] = [];
  const meta: string[] = [];
  const summary: string[] = [];
  const notes: string[] = [];
  const credits: string[] = [];
  const links: { label: string; url: string }[] = [];
  const seenUrls = new Set<string>();
  const seenText = new Set<string>();

  let mode: "summary" | "notes" | "credits" = "summary";

  for (const line of lines) {
    const lower = line.toLowerCase();
    if (NOISE_EXACT.has(lower) || /^[▪▪️•\-–—:|/]+$/.test(line)) continue;

    // Extract hashtags
    if (/^#[A-Za-z0-9_]+$/.test(line)) {
      if (!tags.includes(line)) tags.push(line);
      continue;
    }

    // Extract "Label (https://...)" patterns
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
          // ignore malformed URL
        }
      }
      continue;
    }

    // Clean SourceForge RSS boilerplate
    if (lower.startsWith("link:") || lower.startsWith("url:")) continue;
    if (lower.startsWith("title:")) {
      const filePart = line.replace(/^title:\s*/i, "").split("/").pop()?.trim();
      if (filePart && !seenText.has(filePart)) {
        seenText.add(filePart);
        meta.push(`Package: ${filePart}`);
      }
      continue;
    }
    if (lower.startsWith("published:")) {
      const pub = line.replace(/^published:\s*/i, "").trim();
      if (pub) meta.push(`Published: ${pub}`);
      continue;
    }
    if (lower.startsWith("official website:")) {
      meta.push(line);
      continue;
    }

    if (/^(Updated|Released)\s*:/i.test(line)) {
      meta.push(line);
      continue;
    }

    if (lower.startsWith("notes") || lower.startsWith("changelog")) {
      mode = "notes";
      const rest = line.replace(/^(notes|changelog)\s*:?\s*/i, "").trim();
      if (rest && rest !== ":" && !seenText.has(rest)) {
        seenText.add(rest);
        notes.push(rest);
      }
      continue;
    }
    if (lower.startsWith("credits")) {
      mode = "credits";
      const rest = line.replace(/^credits\s*:?\s*/i, "").trim();
      if (rest && rest !== ":") credits.push(rest);
      continue;
    }

    const cleaned = line.replace(/^[▪▪️•\-*]+\s*/, "").trim();
    if (!cleaned || NOISE_EXACT.has(cleaned.toLowerCase()) || seenText.has(cleaned)) continue;
    seenText.add(cleaned);

    if (mode === "notes") notes.push(cleaned);
    else if (mode === "credits") credits.push(cleaned);
    else summary.push(cleaned);
  }

  return { tags, meta, summary, notes, credits, links };
}

export function ChangelogViewer({ text }: { text: string }) {
  const { tags, meta, summary, notes, credits, links } = parseChangelogText(text);

  return (
    <div className="space-y-4 bg-[#0b0f14] p-4 sm:p-5 rounded-xl border border-slate-800 text-sm">
      {(tags.length > 0 || meta.length > 0) && (
        <div className="flex flex-wrap items-center gap-1.5">
          {meta.map((m, i) => (
            <span
              key={`m-${i}`}
              className="text-[11px] px-2.5 py-0.5 rounded-md bg-emerald-500/10 text-emerald-300 border border-emerald-500/20"
            >
              {m}
            </span>
          ))}
          {tags.map((t, i) => (
            <span
              key={`t-${i}`}
              className="text-[11px] px-2 py-0.5 rounded-md bg-slate-800/80 text-slate-300 font-mono"
            >
              {t}
            </span>
          ))}
        </div>
      )}

      {summary.length > 0 && (
        <div className="space-y-1.5">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Release Highlights
          </h4>
          <div className="space-y-1 text-slate-200">
            {summary.slice(0, 12).map((line, i) => (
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
