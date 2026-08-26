import { describe, expect, it } from "vitest";
import { buildPreviewOverlayHeaderModel } from "./previewOverlayHeaderModel.js";
import { previewResult } from "./previewOverlayModelTestFixtures.js";

describe("previewOverlayHeaderModel", () => {
  it("builds header labels for loading and matched previews", () => {
    expect(
      buildPreviewOverlayHeaderModel({
        activeMatchIndex: 0,
        findQuery: "",
        matchCount: 0,
        previewRequest: { canceling: false, key: "manifest.json" },
      }),
    ).toEqual({
      findCountLabel: "",
      findInputLabel: "Find in preview",
      findInputPlaceholder: "Find in preview",
      findNextLabel: "Next match",
      findPreviousLabel: "Previous match",
      hasFindMatches: false,
      showFind: false,
      subtitle: "Loading preview",
      subtitleHidden: true,
      title: "manifest.json",
    });
    expect(
      buildPreviewOverlayHeaderModel({
        activeMatchIndex: 1,
        findQuery: "ok",
        matchCount: 2,
        preview: previewResult({ bytesFetched: 2048, text: "ok ok" }),
      }),
    ).toEqual({
      findCountLabel: "2 of 2",
      findInputLabel: "Find in preview",
      findInputPlaceholder: "Find in preview",
      findNextLabel: "Next match",
      findPreviousLabel: "Previous match",
      hasFindMatches: true,
      showFind: true,
      subtitle: "Text preview · 2.00 KiB read",
      subtitleHidden: false,
      title: "manifest.json",
    });
  });
});
