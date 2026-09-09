import { type ReactElement, type ReactNode, useLayoutEffect, useMemo, useRef } from "react";

// Only this many matches become DOM elements. All remaining preview text stays selectable.
export const PREVIEW_FIND_HIGHLIGHT_LIMIT = 256;

export interface PreviewFindMatches {
  // UTF-16 start/end pairs preserve the original text, including Unicode case-insensitive matches.
  ranges: Uint32Array;
  count: number;
}

export function indexPreviewTextMatches(
  text: string | undefined,
  query: string,
): PreviewFindMatches {
  if (!text || !query) {
    return { ranges: new Uint32Array(0), count: 0 };
  }
  const matcher = new RegExp(escapeRegExp(query), "giu");
  let ranges = new Uint32Array(1024);
  let count = 0;
  for (const match of text.matchAll(matcher)) {
    if (count * 2 === ranges.length) {
      const expanded = new Uint32Array(ranges.length * 2);
      expanded.set(ranges);
      ranges = expanded;
    }
    ranges[count * 2] = match.index;
    ranges[count * 2 + 1] = match.index + match[0].length;
    count += 1;
  }
  return { ranges: ranges.subarray(0, count * 2), count };
}

export function PreviewFindText({
  text,
  matches,
  activeMatchIndex,
}: {
  text: string;
  matches: PreviewFindMatches;
  activeMatchIndex: number;
}): ReactElement {
  const textRef = useRef<HTMLPreElement>(null);
  const firstMatchIndex =
    Math.floor(activeMatchIndex / PREVIEW_FIND_HIGHLIGHT_LIMIT) * PREVIEW_FIND_HIGHLIGHT_LIMIT;
  const parts = useMemo(
    () => highlightPreviewText(text, matches, firstMatchIndex),
    [text, matches, firstMatchIndex],
  );

  useLayoutEffect(() => {
    // React owns the cached text/marks; this effect owns only the current-match attribute.
    // Moving within a window never replaces text nodes or rebuilds the highlight elements.
    const previous = textRef.current?.querySelector('[aria-current="true"]');
    previous?.removeAttribute("aria-current");
    const current = textRef.current?.querySelector<HTMLElement>(
      `[data-preview-match-index="${activeMatchIndex}"]`,
    );
    current?.setAttribute("aria-current", "true");
    current?.scrollIntoView?.({ block: "center" });
  }, [activeMatchIndex, matches]);

  return (
    <pre
      className="preview-text min-w-0 max-w-full whitespace-pre-wrap break-words [overflow-wrap:anywhere]"
      ref={textRef}
    >
      {parts}
    </pre>
  );
}

function highlightPreviewText(
  text: string,
  matches: PreviewFindMatches,
  firstMatchIndex: number,
): ReactNode {
  if (matches.count === 0) {
    return text;
  }
  const parts: ReactNode[] = [];
  let lastIndex = 0;
  const endMatchIndex = Math.min(matches.count, firstMatchIndex + PREVIEW_FIND_HIGHLIGHT_LIMIT);
  for (let matchIndex = firstMatchIndex; matchIndex < endMatchIndex; matchIndex += 1) {
    const start = matches.ranges[matchIndex * 2]!;
    const end = matches.ranges[matchIndex * 2 + 1]!;
    if (start > lastIndex) {
      parts.push(text.slice(lastIndex, start));
    }
    parts.push(
      <mark
        className="preview-find-match aria-[current=true]:rounded-sm aria-[current=true]:ring-2 aria-[current=true]:ring-ring aria-[current=true]:ring-offset-1"
        data-preview-match-index={matchIndex}
        key={`preview-find-${matchIndex}`}
      >
        {text.slice(start, end)}
      </mark>,
    );
    lastIndex = end;
  }
  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
  return parts;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
}
