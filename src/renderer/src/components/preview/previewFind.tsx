import type { ReactNode } from "react";
import { cn } from "#lib/utils";

export function countPreviewTextMatches(text: string | undefined, query: string): number {
  const matcher = previewFindMatcher(query);
  if (!text || !matcher) {
    return 0;
  }
  let count = 0;
  for (const _match of text.matchAll(matcher)) {
    count += 1;
  }
  return count;
}

export function highlightPreviewText(text: string, query: string, activeMatchIndex = 0): ReactNode {
  const matcher = previewFindMatcher(query);
  if (!matcher) {
    return text;
  }
  const parts: ReactNode[] = [];
  let lastIndex = 0;
  let matchIndex = 0;
  for (const match of text.matchAll(matcher)) {
    const value = match[0];
    const index = match.index ?? lastIndex;
    if (index > lastIndex) {
      parts.push(text.slice(lastIndex, index));
    }
    const isCurrent = matchIndex === activeMatchIndex;
    parts.push(
      <mark
        aria-current={isCurrent ? "true" : undefined}
        className={cn(
          "preview-find-match",
          isCurrent && "rounded-sm ring-2 ring-ring ring-offset-1",
        )}
        key={`preview-find-${matchIndex}`}
      >
        {value}
      </mark>,
    );
    lastIndex = index + value.length;
    matchIndex += 1;
  }
  if (matchIndex === 0) {
    return text;
  }
  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
  return parts;
}

function previewFindMatcher(query: string): RegExp | undefined {
  return query ? new RegExp(escapeRegExp(query), "giu") : undefined;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
}
