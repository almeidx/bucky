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
      contextItems: [{ key: "truncation", label: "Complete" }],
      loadAllCancelButton: undefined,
      pageListCancelButton: undefined,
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
        { key: "truncation", label: "More available" },
        { key: "location", label: "s3://example-backups/logs/" },
      ],
      summaryItems: [
        { key: "items", label: "2 items" },
        { key: "selection", label: "1 selected" },
        { key: "status", label: "Loaded first page." },
      ],
    });
  });

  it("builds prefix and next-page cancel button states", () => {
    expect(
      buildBrowserStatusBarModel({
        page: page(),
        pageListRequest: { canceling: false, kind: "refresh", requestId: "request-1" },
        selectedRowCount: 0,
      }).pageListCancelButton,
    ).toEqual({
      ariaLabel: "Cancel refresh",
      disabled: false,
      label: "Cancel refresh",
    });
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

  it("labels an in-place reload as refreshing", () => {
    expect(
      buildBrowserStatusBarModel({
        page: page({ loading: true }),
        selectedRowCount: 0,
      }).contextItems[0],
    ).toEqual({ key: "truncation", label: "Refreshing" });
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
