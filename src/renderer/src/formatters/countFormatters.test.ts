import { describe, expect, it } from "vitest";
import { formatItemCount, formatSelectionCount, pluralize } from "./countFormatters.js";

describe("count formatters", () => {
  it("formats singular and plural count labels", () => {
    expect(pluralize(1, "bucket")).toBe("1 bucket");
    expect(pluralize(2, "bucket")).toBe("2 buckets");
    expect(pluralize(3, "prefix", "prefixes")).toBe("3 prefixes");
    expect(formatItemCount(1)).toBe("1 item");
    expect(formatItemCount(12_345)).toBe("12,345 items");
  });

  it("formats selection count labels", () => {
    expect(formatSelectionCount(0)).toBe("No selection");
    expect(formatSelectionCount(1)).toBe("1 selected");
    expect(formatSelectionCount(1_234)).toBe("1,234 selected");
  });
});
