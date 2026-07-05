import { describe, expect, it } from "vitest";
import { downloadSelectionFromRows } from "./downloadRequestSelectionState.js";
import { objectRow, prefixRow } from "./downloadRequestStateTestHelpers.js";

describe("download request selection state", () => {
  it("returns undefined for empty selections", () => {
    expect(downloadSelectionFromRows([])).toBeUndefined();
  });

  it("splits selected rows into object keys and prefixes", () => {
    expect(downloadSelectionFromRows([prefixRow, objectRow])).toEqual({
      keys: ["manifest.json"],
      prefixes: ["configs/"],
    });
  });

  it("preserves object-only and prefix-only selection shapes", () => {
    expect(downloadSelectionFromRows([objectRow])).toEqual({
      keys: ["manifest.json"],
      prefixes: [],
    });
    expect(downloadSelectionFromRows([prefixRow])).toEqual({
      keys: [],
      prefixes: ["configs/"],
    });
  });
});
