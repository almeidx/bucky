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
      contextItems: [],
      pageListCancelButton: undefined,
      summaryItems: [
        { key: "items", label: "2 items" },
        { key: "selection", label: "No selection" },
        { key: "status", label: "End of prefix." },
      ],
    });
  });

  it("keeps paging-owned idle status quiet while retaining location context", () => {
    expect(
      buildBrowserStatusBarModel({
        page: page({
          continuationMessage: "More rows available.",
          isTruncated: true,
          status: "More rows available.",
        }),
        selectedRowCount: 1,
        statusLocation: "s3://example-backups/logs/",
      }),
    ).toMatchObject({
      contextItems: [{ key: "location", label: "s3://example-backups/logs/" }],
      summaryItems: [
        { key: "items", label: "2 items" },
        { key: "selection", label: "1 selected" },
      ],
    });
  });

  it("keeps initial-prefix cancellation in the status bar", () => {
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
  });

  it("does not present an empty loading location as complete", () => {
    expect(
      buildBrowserStatusBarModel({
        page: page({ loading: true, rows: [], status: "Loading prefix." }),
        selectedRowCount: 0,
      }),
    ).toMatchObject({
      announcement: "Loading prefix.",
      contextItems: [{ key: "truncation", label: "Loading" }],
      summaryItems: [
        { key: "items", label: "Loading items" },
        { key: "selection", label: "No selection" },
      ],
    });
  });

  it("leaves empty-state failures visible only in the file tree while announcing them", () => {
    expect(
      buildBrowserStatusBarModel({
        page: page({
          rows: [],
          status: "The bucket appears to live in a different region.",
        }),
        selectedRowCount: 0,
      }),
    ).toMatchObject({
      announcement: "The bucket appears to live in a different region.",
      summaryItems: [
        { key: "items", label: "0 items" },
        { key: "selection", label: "No selection" },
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

  it("keeps active load-all progress quiet without hiding cancellation failures", () => {
    expect(
      buildBrowserStatusBarModel({
        loadAllRequest: { canceling: false, loadedCount: 2, requestId: "request-1" },
        page: page({ loading: true, status: "Loading all rows (2 loaded)." }),
        selectedRowCount: 0,
      }),
    ).toMatchObject({
      announcement: "Loading all rows (2 loaded).",
      summaryItems: [
        { key: "items", label: "2 items" },
        { key: "selection", label: "No selection" },
      ],
    });
    expect(
      buildBrowserStatusBarModel({
        loadAllRequest: { canceling: true, loadedCount: 2, requestId: "request-1" },
        page: page({
          loading: true,
          status: "Cancel load all failed: IPC unavailable.",
        }),
        selectedRowCount: 0,
      }),
    ).toMatchObject({
      announcement: undefined,
      summaryItems: [
        { key: "items", label: "2 items" },
        { key: "selection", label: "No selection" },
        { key: "status", label: "Cancel load all failed: IPC unavailable." },
      ],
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
