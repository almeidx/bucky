import { describe, expect, it } from "vitest";
import type { ListPrefixResult, ObjectRow } from "../../../../shared/types.js";
import {
  STALE_DIRECT_JUMP_STATUS,
  directJumpObjectPageForRows,
  failedDirectJumpObjectPage,
  failedDirectJumpTabUpdateObjectPage,
  resolvedDirectJumpObjectPage,
  resolvingDirectJumpObjectPage,
  staleDirectJumpObjectPage,
} from "./directJumpState.js";

const objectRow: ObjectRow = {
  displayName: "manifest.json",
  id: "object:manifest.json",
  key: "manifest.json",
  type: "object",
};

describe("direct jump object page state", () => {
  it("builds object-page state for row results", () => {
    const rows = listResult([objectRow], {
      continuationToken: "page-2",
      isTruncated: true,
      statusMessage: "Loaded first page.",
    });

    expect(directJumpObjectPageForRows(rows, false)).toEqual({
      continuationToken: "page-2",
      fullyLoaded: false,
      isTruncated: true,
      loading: false,
      rows: [objectRow],
      status: "Loaded first page.",
    });
    expect(directJumpObjectPageForRows(rows, true).status).toBe(
      "Loaded 1 rows; row soft ceiling reached.",
    );
  });

  it("builds resolving, resolved, and stale object-page status updates", () => {
    expect(
      resolvingDirectJumpObjectPage({
        fullyLoaded: true,
        isTruncated: false,
        loading: false,
        rows: [objectRow],
        status: "Ready.",
      }),
    ).toEqual({
      fullyLoaded: true,
      isTruncated: false,
      loading: true,
      rows: [objectRow],
      status: "Resolving path.",
    });
    expect(
      resolvedDirectJumpObjectPage({
        fullyLoaded: true,
        isTruncated: false,
        loading: true,
        rows: [objectRow],
        status: "Resolving path.",
      }),
    ).toEqual({
      fullyLoaded: true,
      isTruncated: false,
      loading: false,
      rows: [objectRow],
      status: "Path resolved.",
    });
    expect(
      staleDirectJumpObjectPage({
        fullyLoaded: false,
        isTruncated: true,
        loading: true,
        rows: [objectRow],
        status: "Resolving path.",
      }),
    ).toEqual({
      fullyLoaded: false,
      isTruncated: true,
      loading: false,
      rows: [objectRow],
      status: STALE_DIRECT_JUMP_STATUS,
    });
  });

  it("builds failed object-page status updates", () => {
    expect(
      failedDirectJumpObjectPage("Path jump failed.")({
        fullyLoaded: true,
        isTruncated: false,
        loading: true,
        rows: [objectRow],
        status: "Resolving path.",
      }),
    ).toEqual({
      fullyLoaded: true,
      isTruncated: false,
      loading: false,
      rows: [objectRow],
      status: "Path jump failed.",
    });
    expect(
      failedDirectJumpTabUpdateObjectPage(new Error("State store unavailable."))({
        fullyLoaded: true,
        isTruncated: false,
        loading: true,
        rows: [objectRow],
        status: "Resolving path.",
      }).status,
    ).toBe("Path update failed: State store unavailable.");
  });
});

function listResult(rows: ObjectRow[], state: Partial<ListPrefixResult> = {}): ListPrefixResult {
  return {
    bucket: "example-backups",
    prefix: "configs/",
    rows,
    isTruncated: false,
    loadedCount: rows.length,
    statusMessage: "End of prefix.",
    ...state,
  };
}
