import type { ReactNode } from "react";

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

export function highlightPreviewText(text: string, query: string): ReactNode {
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
    parts.push(
      <mark className="preview-find-match" key={`preview-find-${matchIndex}`}>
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
