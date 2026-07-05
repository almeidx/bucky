import { describe, expect, it } from "vitest";
import { optimisticRenameInspectorDetails } from "./optimisticRenameInspectorState.js";
import { headDetails, row, source } from "./optimisticRenameStateTestHelpers.js";

describe("optimisticRenameInspectorState", () => {
  it("retargets inspector details for the renamed object key", () => {
    const details = headDetails(row.key);

    expect(
      optimisticRenameInspectorDetails(details, row.key, "api/renamed space.json", source.bucket),
    ).toEqual({
      ...details,
      key: "api/renamed space.json",
      escapedKey: "api/renamed space.json",
      s3Uri: "s3://example-backups/api/renamed space.json",
    });
  });

  it("returns the original details object for nonmatching keys", () => {
    const details = headDetails(row.key);

    expect(
      optimisticRenameInspectorDetails(
        details,
        "api/other.json",
        "api/renamed.json",
        source.bucket,
      ),
    ).toBe(details);
  });

  it("returns undefined when no inspector details are loaded", () => {
    expect(
      optimisticRenameInspectorDetails(undefined, row.key, "api/renamed.json", source.bucket),
    ).toBeUndefined();
  });
});
