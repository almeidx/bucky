import { describe, expect, it } from "vitest";
import { startupRegionMismatchDialogState } from "./startupPrefixState.js";
import {
  connection,
  connectionId,
  regionError,
  snapshot,
  tab,
} from "./startupPrefixStateTestHelpers.js";

describe("startup prefix region dialog state", () => {
  it("builds startup region mismatch dialog state for adoptable errors", () => {
    const active = tab();
    const dialog = startupRegionMismatchDialogState({
      active,
      error: regionError,
      snapshot: snapshot([connection()]),
    });

    expect(dialog).toEqual({
      kind: "region-mismatch",
      connectionId,
      bucket: "example-backups",
      currentRegion: "us-east-1",
      correctRegion: "eu-west-1",
      retryTab: active,
    });
    expect(dialog?.retryTab).toBe(active);
    expect(dialog).not.toHaveProperty("objectPageStatus");
  });

  it("uses remembered bucket regions when building startup region mismatch dialogs", () => {
    expect(
      startupRegionMismatchDialogState({
        active: tab({ bucket: "archive-bucket" }),
        error: regionError,
        snapshot: snapshot([
          connection({
            bucketRegions: { "archive-bucket": "us-west-1" },
          }),
        ]),
      }),
    ).toEqual({
      kind: "region-mismatch",
      connectionId,
      bucket: "archive-bucket",
      currentRegion: "us-west-1",
      correctRegion: "eu-west-1",
      retryTab: tab({ bucket: "archive-bucket" }),
    });
  });
});
