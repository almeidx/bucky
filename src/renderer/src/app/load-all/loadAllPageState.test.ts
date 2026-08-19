import { describe, expect, it } from "vitest";
import { objectPage, objectRows } from "./loadAllStateTestFixtures.js";
import { failedLoadAllObjectPage, loadAllProgressObjectPage } from "./loadAllContinuationRunner.js";
import {
  STALE_LOAD_ALL_STATUS,
  cancelingLoadAllObjectPage,
  loadAllCancelFailureObjectPage,
  loadingLoadAllObjectPage,
  staleLoadAllObjectPage,
} from "./loadAllStatusState.js";
import { canceledLoadAllObjectPage, loadAllSoftCeilingObjectPage } from "./loadAllRunnerGuards.js";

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

describe("loadAllStatusState", () => {
  it("builds loading, canceling, cancel-failure, and stale page updates from the current page", () => {
    const page = objectPage({ loading: false, status: "Loaded first page." });

    expect(loadingLoadAllObjectPage(page)).toEqual({
      ...page,
      loading: true,
      status: "Loading all rows.",
    });
    expect(cancelingLoadAllObjectPage(page)).toEqual({
      ...page,
      status: "Canceling load all.",
    });
    expect(loadAllCancelFailureObjectPage(page, "Cancel load all", "IPC unavailable.")).toEqual({
      ...page,
      status: "Cancel load all failed: IPC unavailable.",
    });
    expect(staleLoadAllObjectPage({ ...page, loading: true })).toEqual({
      ...page,
      loading: false,
      status: STALE_LOAD_ALL_STATUS,
    });
  });
});

describe("loadAllTerminalState", () => {
  it("builds canceled and row-ceiling pages with count-based statuses", () => {
    const rows = objectRows(1200);
    const snapshot = {
      rows,
      continuationToken: "next-page",
      isTruncated: true,
    };

    expect(canceledLoadAllObjectPage(snapshot)).toEqual({
      rows,
      continuationToken: "next-page",
      isTruncated: true,
      loading: false,
      status: "Load all canceled after 1,200 loaded.",
      fullyLoaded: false,
    });
    expect(loadAllSoftCeilingObjectPage(snapshot)).toEqual({
      rows,
      continuationToken: "next-page",
      isTruncated: true,
      loading: false,
      status: "Loaded 1,200 rows; row soft ceiling reached.",
      fullyLoaded: false,
    });
  });
});
