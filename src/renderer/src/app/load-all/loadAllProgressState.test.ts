import { describe, expect, it } from "vitest";
import { objectRows } from "./loadAllStateTestFixtures.js";
import { failedLoadAllObjectPage, loadAllProgressObjectPage } from "./loadAllProgressState.js";

describe("loadAllProgressState", () => {
  it("builds progress pages for continuing and complete load-all responses", () => {
    const rows = objectRows(3);

    expect(
      loadAllProgressObjectPage({
        rows,
        continuationToken: "more",
        isTruncated: true,
        statusMessage: "Loaded page.",
      }),
    ).toEqual({
      rows,
      continuationToken: "more",
      isTruncated: true,
      loading: true,
      status: "Loading all rows (3 loaded).",
      fullyLoaded: false,
    });
    expect(
      loadAllProgressObjectPage({
        rows,
        continuationToken: undefined,
        isTruncated: false,
        statusMessage: "Loaded 3 rows.",
      }),
    ).toEqual({
      rows,
      continuationToken: undefined,
      isTruncated: false,
      loading: false,
      status: "Loaded 3 rows.",
      fullyLoaded: true,
    });
  });

  it("builds failed pages while preserving exact fallback semantics", () => {
    const rows = objectRows(2);

    expect(
      failedLoadAllObjectPage({
        rows,
        continuationToken: "next",
        isTruncated: true,
        status: "Provider unavailable.",
      }),
    ).toEqual({
      rows,
      continuationToken: "next",
      isTruncated: true,
      loading: false,
      status: "Provider unavailable.",
      fullyLoaded: false,
    });
    expect(
      failedLoadAllObjectPage({
        rows,
        continuationToken: undefined,
        isTruncated: false,
      }).status,
    ).toBe("Load all failed.");
    expect(
      failedLoadAllObjectPage({
        rows,
        continuationToken: undefined,
        isTruncated: false,
        status: "",
      }).status,
    ).toBe("");
  });
});
