/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DEFAULT_PREVIEW_BYTE_LIMIT } from "../../../../shared/constants.js";
import {
  indexPreviewTextMatches,
  PREVIEW_FIND_HIGHLIGHT_LIMIT,
  PreviewFindText,
} from "./previewFind.js";

describe("preview find match indexing", () => {
  it.each([
    { text: undefined, query: "ok", ranges: [] },
    { text: "", query: "ok", ranges: [] },
    { text: "ok", query: "", ranges: [] },
    { text: "ok", query: "missing", ranges: [] },
    { text: "aaa", query: "aa", ranges: [0, 2] },
    { text: "İx KkK", query: "k", ranges: [3, 4, 4, 5, 5, 6] },
    { text: "İx KkK", query: "x", ranges: [1, 2] },
    { text: "😀x😀", query: "😀", ranges: [0, 2, 3, 5] },
    { text: "𐐀x𐐨", query: "𐐨", ranges: [0, 2, 3, 5] },
    { text: "a.*[x]\\ a.*[X]\\", query: ".*[x]\\", ranges: [1, 7, 9, 15] },
  ])("indexes literal, non-overlapping matches: $text / $query", ({ text, query, ranges }) => {
    const matches = indexPreviewTextMatches(text, query);
    expect([...matches.ranges]).toEqual(ranges);
    expect(matches.count).toBe(ranges.length / 2);
  });

  it("indexes every match at the preview byte limit in compact numeric storage", () => {
    const matches = indexPreviewTextMatches("a".repeat(DEFAULT_PREVIEW_BYTE_LIMIT), "a");
    expect(matches.count).toBe(DEFAULT_PREVIEW_BYTE_LIMIT);
    expect(matches.ranges[0]).toBe(0);
    expect(matches.ranges.at(-1)).toBe(DEFAULT_PREVIEW_BYTE_LIMIT);
    expect(matches.ranges.buffer.byteLength).toBeLessThanOrEqual(DEFAULT_PREVIEW_BYTE_LIMIT * 16);
  });
});

describe("preview find highlight rendering", () => {
  it("bounds nodes across windows while preserving the complete preview text", () => {
    const text = "a ".repeat(DEFAULT_PREVIEW_BYTE_LIMIT / 2);
    const matches = indexPreviewTextMatches(text, "a");
    const { container, rerender } = render(
      <PreviewFindText text={text} matches={matches} activeMatchIndex={0} />,
    );

    for (const activeMatchIndex of [0, 255, 256, 257, 255, matches.count - 1, 0]) {
      rerender(
        <PreviewFindText text={text} matches={matches} activeMatchIndex={activeMatchIndex} />,
      );
      const pre = container.querySelector("pre")!;
      expect(pre.textContent).toBe(text);
      // Keep an independent resource ceiling so raising the implementation limit cannot weaken it.
      expect(pre.querySelectorAll("mark").length).toBeLessThanOrEqual(256);
      expect(pre.childNodes.length).toBeLessThanOrEqual(PREVIEW_FIND_HIGHLIGHT_LIMIT * 2 + 1);
      expect(pre.querySelectorAll('[aria-current="true"]')).toHaveLength(1);
      expect(pre.querySelector('[aria-current="true"]')).toHaveAttribute(
        "data-preview-match-index",
        String(activeMatchIndex),
      );
    }
  });

  it("changes only current-match attributes within a window and retains text selection", () => {
    const text = "ok other OK";
    const matches = indexPreviewTextMatches(text, "ok");
    const { container, rerender } = render(
      <PreviewFindText text={text} matches={matches} activeMatchIndex={0} />,
    );
    const pre = container.querySelector("pre")!;
    const marks = pre.querySelectorAll("mark");
    const range = document.createRange();
    range.selectNodeContents(pre);
    const selection = window.getSelection()!;
    selection.removeAllRanges();
    selection.addRange(range);
    const observer = new MutationObserver(() => {});
    observer.observe(pre, {
      attributes: true,
      characterData: true,
      childList: true,
      subtree: true,
    });
    try {
      rerender(<PreviewFindText text={text} matches={matches} activeMatchIndex={1} />);
      const mutations = observer.takeRecords();
      expect(mutations).toHaveLength(2);
      expect(mutations.every((mutation) => mutation.type === "attributes")).toBe(true);
      expect(mutations.map((mutation) => mutation.attributeName)).toEqual([
        "aria-current",
        "aria-current",
      ]);
      expect(pre.querySelectorAll("mark")[0]).toBe(marks[0]);
      expect(pre.querySelectorAll("mark")[1]).toBe(marks[1]);
      expect(marks[0]).not.toHaveAttribute("aria-current");
      expect(marks[1]).toHaveAttribute("aria-current", "true");
      expect(selection.toString()).toBe(text);
    } finally {
      observer.disconnect();
      selection.removeAllRanges();
    }
  });
});
