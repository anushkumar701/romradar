"use client";

import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, X, ExternalLink, Image as ImageIcon } from "lucide-react";

export function ScreenshotGallery({
  screenshots,
  romName,
}: {
  screenshots: string[];
  romName: string;
}) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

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

  return (
    <div className="rounded-2xl border border-slate-800 bg-[#121821] p-6 space-y-4">
      <h2 className="text-lg font-bold text-white flex items-center gap-2">
        <ImageIcon className="w-5 h-5 text-emerald-400" />
        Screenshots ({screenshots.length})
      </h2>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {screenshots.map((imgUrl, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => setActiveIndex(idx)}
            className="group overflow-hidden rounded-xl border border-slate-800 bg-[#0b0f14] hover:border-emerald-500/40 transition cursor-pointer text-left"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={imgUrl}
              alt={`${romName} screenshot ${idx + 1}`}
              loading="lazy"
              referrerPolicy="no-referrer"
              className="w-full h-48 object-cover group-hover:scale-105 transition-transform duration-300"
            />
          </button>
        ))}
      </div>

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
