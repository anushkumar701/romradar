"use client";

import ReactMarkdown from "react-markdown";
import rehypeSanitize from "rehype-sanitize";

export function MarkdownChangelog({ content }: { content: string }) {
  return (
    <div className="prose prose-sm max-w-none text-[var(--text-muted)] prose-headings:text-[var(--text)] prose-strong:text-[var(--text)] prose-a:text-[var(--accent-text)] prose-code:text-[var(--accent-text)]">
      <ReactMarkdown rehypePlugins={[rehypeSanitize]}>{content}</ReactMarkdown>
    </div>
  );
}
