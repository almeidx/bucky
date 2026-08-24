import { describe, expect, it } from "vitest";
import type { ObjectPageState } from "../../../state/objectPageStore.js";
import { buildBrowserStatusBarModel } from "./browserStatusBarModel.js";

describe("browserStatusBarModel", () => {
  it("builds summary and complete context items without a location", () => {
    expect(
      buildBrowserStatusBarModel({
        page: page({ status: "End of prefix." }),
        selectedRowCount: 0,
      }),
    ).toEqual({
      announcement: undefined,
      contextItems: [{ key: "truncation", label: "Complete", variant: "outline" }],
      loadAllCancelButton: undefined,
      pageListCancelButton: undefined,
      retryNextPageButton: undefined,
      summaryItems: [
        { key: "items", label: "2 items" },
        { key: "selection", label: "No selection" },
        { key: "status", label: "End of prefix." },
      ],
    });
  });

  it("includes selected counts, truncation text, and optional status location", () => {
    expect(
      buildBrowserStatusBarModel({
        page: page({ isTruncated: true, status: "Loaded first page." }),
        selectedRowCount: 1,
        statusLocation: "s3://example-backups/logs/",
      }),
    ).toMatchObject({
      contextItems: [
        { key: "truncation", label: "More available", variant: "outline" },
        { key: "location", label: "s3://example-backups/logs/" },
      ],
      summaryItems: [
        { key: "items", label: "2 items" },
        { key: "selection", label: "1 selected" },
        { key: "status", label: "Loaded first page." },
      ],
    });
  });

  it("builds initial-prefix and next-page cancel button states", () => {
    expect(
      buildBrowserStatusBarModel({
        page: page({ rows: [] }),
        pageListRequest: { canceling: false, kind: "refresh", requestId: "request-1" },
        selectedRowCount: 0,
      }).pageListCancelButton,
    ).toEqual({
      ariaLabel: "Cancel prefix load",
      disabled: false,
      label: "Cancel load",
    });
    expect(
      buildBrowserStatusBarModel({
        page: page(),
        pageListRequest: { canceling: true, kind: "prefetch", requestId: "request-2" },
        selectedRowCount: 0,
      }).pageListCancelButton,
    ).toEqual({
      ariaLabel: "Cancel next page load",
      disabled: true,
      label: "Canceling",
    });
  });

  it("does not present an empty loading location as complete", () => {
    expect(
      buildBrowserStatusBarModel({
        page: page({ loading: true, rows: [], status: "Loading prefix." }),
        selectedRowCount: 0,
      }),
    ).toMatchObject({
      contextItems: [{ key: "truncation", label: "Loading" }],
      summaryItems: [
        { key: "items", label: "Loading items" },
        { key: "selection", label: "No selection" },
        { key: "status", label: "Loading prefix." },
      ],
    });
  });

  it("moves in-place refresh feedback out of the visible status bar", () => {
    expect(
      buildBrowserStatusBarModel({
        page: page({ loading: true, status: "Refreshing objects." }),
        pageListRequest: { canceling: false, kind: "refresh", requestId: "request-1" },
        selectedRowCount: 0,
      }),
    ).toMatchObject({
      announcement: "Refreshing objects.",
      contextItems: [],
      pageListCancelButton: undefined,
      summaryItems: [
        { key: "items", label: "2 items" },
        { key: "selection", label: "No selection" },
      ],
    });
  });

  it("distinguishes active, failed, and ceiling-paused continuation states", () => {
    expect(
      buildBrowserStatusBarModel({
        page: page({ isTruncated: true, loading: true, status: "Loading next page." }),
        pageListRequest: { canceling: false, kind: "prefetch", requestId: "request-2" },
        selectedRowCount: 0,
      }).contextItems,
    ).toEqual([
      { key: "truncation", label: "More available", variant: "outline" },
      {
        busy: true,
        key: "continuation",
        label: "Loading more",
        variant: "secondary",
      },
    ]);

    expect(
      buildBrowserStatusBarModel({
        page: page({ continuationStatus: "failed", isTruncated: true }),
        selectedRowCount: 0,
      }),
    ).toMatchObject({
      contextItems: [
        { key: "truncation", label: "More available", variant: "outline" },
        { key: "continuation", label: "Load failed", variant: "destructive" },
      ],
      retryNextPageButton: {
        ariaLabel: "Retry next page",
        disabled: false,
        label: "Retry",
      },
    });

    expect(
      buildBrowserStatusBarModel({
        page: page({ continuationStatus: "row-ceiling", isTruncated: true }),
        selectedRowCount: 0,
      }).contextItems,
    ).toEqual([
      { key: "truncation", label: "More available", variant: "outline" },
      { key: "continuation", label: "Limit reached", variant: "secondary" },
    ]);
  });

  it("builds load-all cancel button states", () => {
    expect(
      buildBrowserStatusBarModel({
        loadAllRequest: { canceling: false, loadedCount: 2, requestId: "request-1" },
        page: page(),
        selectedRowCount: 0,
      }).loadAllCancelButton,
    ).toEqual({
      ariaLabel: "Cancel load all rows",
      disabled: false,
      label: "Cancel load all",
    });
    expect(
      buildBrowserStatusBarModel({
        loadAllRequest: { canceling: true, loadedCount: 2, requestId: "request-1" },
        page: page(),
        selectedRowCount: 0,
      }).loadAllCancelButton,
    ).toMatchObject({
      disabled: true,
      label: "Canceling",
    });
  });
});

function page(patch: Partial<ObjectPageState> = {}): ObjectPageState {
  return {
    fullyLoaded: true,
    isTruncated: false,
    loading: false,
    rows: [
      { displayName: "alpha.txt", id: "object:alpha.txt", key: "alpha.txt", type: "object" },
      { displayName: "logs/", id: "prefix:logs/", key: "logs/", type: "prefix" },
    ],
    status: "Ready.",
    ...patch,
  };
}
