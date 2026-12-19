"use client";

import { useState } from "react";
import ReactMarkdown from "react-markdown";
import rehypeSanitize from "rehype-sanitize";

export function MarkdownChangelog({
  content,
  sourceUrl,
}: {
  content: string | null | undefined;
  sourceUrl?: string | null;
}) {
  const [expanded, setExpanded] = useState(false);

  if (!content || !content.trim()) {
    return (
      <p className="text-sm text-[var(--text-muted)]">
        Changelog not provided by the maintainer.
        {sourceUrl && (
          <>
            {" "}
            <a
              href={sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[var(--accent-text)] font-medium hover:underline"
            >
              View original post →
            </a>
          </>
        )}
      </p>
    );
  }

  const lines = content.trim().split("\n");
  const isLong = lines.length > 8 || content.length > 500;

  return (
    <div className="space-y-2">
      <div
        className={`prose prose-sm max-w-none text-[var(--text-muted)] prose-headings:text-[var(--text)] prose-strong:text-[var(--text)] prose-a:text-[var(--accent-text)] prose-code:text-[var(--accent-text)] ${
          !expanded && isLong ? "line-clamp-8" : ""
        }`}
      >
        <ReactMarkdown rehypePlugins={[rehypeSanitize]}>{content}</ReactMarkdown>
      </div>
      {isLong && (
        <button
          type="button"
          onClick={() => setExpanded(!expanded)}
          className="min-h-[44px] inline-flex items-center text-xs font-semibold text-[var(--accent-text)] hover:underline cursor-pointer"
        >
          {expanded ? "Show less" : "Show full changelog"}
        </button>
      )}
    </div>
  );
}
