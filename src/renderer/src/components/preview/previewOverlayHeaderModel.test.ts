import { describe, expect, it } from "vitest";
import { buildPreviewOverlayHeaderModel } from "./previewOverlayHeaderModel.js";
import { previewResult } from "./previewOverlayModelTestFixtures.js";

describe("previewOverlayHeaderModel", () => {
  it("builds header labels for loading and matched previews", () => {
    expect(
      buildPreviewOverlayHeaderModel({
        findQuery: "",
        matchCount: 0,
        previewRequest: { canceling: false, key: "manifest.json" },
      }),
    ).toEqual({
      findCountLabel: "",
      findInputLabel: "Find in preview",
      findInputPlaceholder: "Find in preview",
      subtitle: "Loading preview",
      title: "manifest.json",
    });
    expect(
      buildPreviewOverlayHeaderModel({
        findQuery: "ok",
        matchCount: 2,
        preview: previewResult({ bytesFetched: 2048, text: "ok ok" }),
      }),
    ).toEqual({
      findCountLabel: "2 matches",
      findInputLabel: "Find in preview",
      findInputPlaceholder: "Find in preview",
      subtitle: "Text preview · 2.00 KiB read",
      title: "manifest.json",
    });
  });
});
