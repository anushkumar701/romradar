"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, X, ExternalLink, Image as ImageIcon } from "lucide-react";

export function ScreenshotGallery({
  screenshots,
  romName,
  releaseId,
  sourceUrl,
  isRomFallback,
}: {
  screenshots: string[];
  romName: string;
  releaseId?: number;
  sourceUrl?: string | null;
  isRomFallback?: boolean;
}) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [retriedUrls, setRetriedUrls] = useState<Record<string, boolean>>({});
  const [failedUrls, setFailedUrls] = useState<Record<string, boolean>>({});
  const [reported, setReported] = useState(false);

  const visibleScreenshots = (screenshots || []).filter((u) => !failedUrls[u]);

  useEffect(() => {
    if (activeIndex === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setActiveIndex(null);
      else if (e.key === "ArrowRight") {
        setActiveIndex((prev) =>
          prev === null ? null : (prev + 1) % screenshots.length
        );
      } else if (e.key === "ArrowLeft") {
        setActiveIndex((prev) =>
          prev === null ? null : (prev - 1 + screenshots.length) % screenshots.length
        );
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeIndex, screenshots.length]);

  if (!screenshots || screenshots.length === 0) return null;

  function handleImageError(url: string) {
    if (!retriedUrls[url]) {
      setRetriedUrls((prev) => ({ ...prev, [url]: true }));
      return;
    }
    setFailedUrls((prev) => ({ ...prev, [url]: true }));
    if (releaseId && !reported) {
      setReported(true);
      let host = "";
      try {
        host = new URL(url).hostname;
      } catch {
        host = "";
      }
      fetch("/api/screenshots/report-error", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ releaseId, host }),
      }).catch(() => {});
    }
  }

  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-bold text-[var(--text)] flex items-center gap-2">
          <ImageIcon className="w-5 h-5 text-[var(--accent)]" />
          Screenshots ({visibleScreenshots.length})
        </h2>
        {isRomFallback ? (
          <span className="text-xs text-[var(--text-muted)]">
            ROM screenshots (UI may differ on your device)
          </span>
        ) : sourceUrl ? (
          <a
            href={sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs text-[var(--accent-text)] hover:underline"
          >
            Screenshots from the maintainer&apos;s post ↗
          </a>
        ) : (
          <span className="text-xs text-[var(--text-muted)]">
            Screenshots from the maintainer&apos;s post
          </span>
        )}
      </div>
      {visibleScreenshots.length === 0 ? (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-4 text-sm text-[var(--text-muted)]">
          Screenshots could not be loaded.
          {sourceUrl && (
            <>
              {" "}
              <a
                href={sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[var(--accent-text)] font-medium hover:underline"
              >
                View on source post ↗
              </a>
            </>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {visibleScreenshots.map((imgUrl, idx) => (
            <button
              key={`${imgUrl}-${retriedUrls[imgUrl] ? "retry" : "init"}`}
              type="button"
              onClick={() => setActiveIndex(idx)}
              className="group overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] hover:border-[var(--accent)] transition cursor-pointer text-left"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={
                  retriedUrls[imgUrl]
                    ? `${imgUrl}${imgUrl.includes("?") ? "&" : "?"}_retry=1`
                    : imgUrl
                }
                alt={`${romName} screenshot ${idx + 1}`}
                loading="lazy"
                referrerPolicy="no-referrer"
                onError={() => handleImageError(imgUrl)}
                className="w-full h-48 object-cover group-hover:scale-105 transition-transform duration-300"
              />
            </button>
          ))}
        </div>
      )}

      {activeIndex !== null && (
        <div
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex flex-col items-center justify-center p-4"
          onClick={() => setActiveIndex(null)}
          role="dialog"
          aria-modal="true"
          aria-label={`${romName} screenshot viewer`}
        >
          <div
            className="w-full max-w-4xl flex items-center justify-between text-xs text-slate-300 mb-3"
            onClick={(e) => e.stopPropagation()}
          >
            <span className="font-mono">
              {activeIndex + 1} / {screenshots.length} — Use ← / → arrow keys or Esc
            </span>
            <div className="flex items-center gap-3">
              <a
                href={screenshots[activeIndex]}
                target="_blank"
                rel="noopener noreferrer"
                className="text-emerald-400 hover:underline flex items-center gap-1"
              >
                Open Original <ExternalLink className="w-3 h-3" />
              </a>
              <button
                type="button"
                onClick={() => setActiveIndex(null)}
                aria-label="Close gallery"
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div
            className="relative flex items-center justify-center w-full max-w-4xl max-h-[75vh]"
            onClick={(e) => e.stopPropagation()}
          >
            {screenshots.length > 1 && (
              <button
                type="button"
                onClick={() =>
                  setActiveIndex((activeIndex - 1 + screenshots.length) % screenshots.length)
                }
                aria-label="Previous screenshot"
                className="absolute left-2 p-2.5 rounded-full bg-black/60 hover:bg-black/80 text-white border border-slate-700 cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            )}

            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={screenshots[activeIndex]}
              alt={`${romName} screenshot ${activeIndex + 1}`}
              referrerPolicy="no-referrer"
              className="max-h-[75vh] max-w-full rounded-xl object-contain border border-slate-800"
            />

            {screenshots.length > 1 && (
              <button
                type="button"
                onClick={() => setActiveIndex((activeIndex + 1) % screenshots.length)}
                aria-label="Next screenshot"
                className="absolute right-2 p-2.5 rounded-full bg-black/60 hover:bg-black/80 text-white border border-slate-700 cursor-pointer"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            )}
          </div>

          {screenshots.length > 1 && (
            <div
              className="flex gap-2 mt-4 overflow-x-auto max-w-4xl py-1"
              onClick={(e) => e.stopPropagation()}
            >
              {screenshots.map((thumb, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  className={`w-14 h-14 rounded-lg overflow-hidden border-2 shrink-0 cursor-pointer transition ${
                    idx === activeIndex ? "border-emerald-400" : "border-transparent opacity-60 hover:opacity-100"
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={thumb} alt="" className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
