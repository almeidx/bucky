import { describe, expect, it } from "vitest";
import type {
  BrowseTabState,
  ConnectionId,
  NormalizedError,
  ObjectRow,
  TabId,
} from "../../../../../shared/types.js";
import type { DialogSource } from "../../../state/dialogSources.js";
import type { ObjectPageState } from "../../../state/objectPageStore.js";
import {
  isObjectDetailsLoadSourceActive,
  objectDetailsLoadErrorBucketStatus,
  objectDetailsLoadFailedObjectPage,
  objectDetailsLoadFailureStatus,
} from "./objectDetailsLoadState.js";

const connectionId = "connection-1" as ConnectionId;
const tabId = "tab-1" as TabId;

describe("objectDetailsLoadState", () => {
  it("checks optional expected sources against the active tab", () => {
    expect(isObjectDetailsLoadSourceActive(undefined, undefined)).toBe(true);
    expect(isObjectDetailsLoadSourceActive(undefined, source())).toBe(false);
    expect(isObjectDetailsLoadSourceActive(activeTab(), source())).toBe(true);
    expect(isObjectDetailsLoadSourceActive(activeTab({ prefix: "archive/" }), source())).toBe(
      false,
    );
  });

  it("maps provider-wide object detail errors to bucket status updates", () => {
    const networkError = normalizedError("network", "The provider is offline.");
    const objectError = normalizedError("access-denied", "The object is private.");

    expect(objectDetailsLoadErrorBucketStatus(networkError)).toEqual({
      status: "error",
      error: networkError,
    });
    expect(objectDetailsLoadErrorBucketStatus(objectError)).toBeUndefined();
    expect(objectDetailsLoadErrorBucketStatus("provider closed stream")).toBeUndefined();
  });

  it("builds object detail failure statuses and object-page updates", () => {
    expect(objectDetailsLoadFailureStatus(normalizedError("network", "Provider offline."))).toBe(
      "Provider offline.",
    );
    expect(objectDetailsLoadFailureStatus(new Error("Head request failed."))).toBe(
      "Head request failed.",
    );
    expect(objectDetailsLoadFailureStatus("closed")).toBe("Object details failed.");
    expect(
      objectDetailsLoadFailedObjectPage(objectPage(), new Error("Head request failed.")),
    ).toEqual({
      ...objectPage(),
      loading: false,
      status: "Head request failed.",
    });
  });

  it("preserves existing object page fields after detail failures", () => {
    const row: ObjectRow = {
      id: "object:logs/current.json",
      type: "object",
      key: "logs/current.json",
      displayName: "current.json",
    };
    const page: ObjectPageState = {
      rows: [row],
      continuationToken: "page-2",
      isTruncated: true,
      loading: true,
      status: "Loading details...",
      fullyLoaded: false,
    };

    expect(objectDetailsLoadFailedObjectPage(page, new Error("Head failed."))).toEqual({
      ...page,
      loading: false,
      status: "Head failed.",
    });
  });
});

function source(): DialogSource {
  return {
    tabId,
    connectionId,
    bucket: "example-backups",
    prefix: "",
  };
}

function activeTab(patch: Partial<BrowseTabState> = {}): BrowseTabState {
  return {
    id: tabId,
    connectionId,
    bucket: "example-backups",
    prefix: "",
    filterText: "",
    selectedKeys: [],
    selectedRowIds: [],
    loaded: true,
    historyBack: [],
    historyForward: [],
    ...patch,
  };
}

function normalizedError(category: NormalizedError["category"], message: string): NormalizedError {
  return {
    category,
    title: "Provider error",
    message,
    hint: "Try again.",
  };
}

function objectPage(): ObjectPageState {
  return {
    rows: [],
    isTruncated: false,
    loading: true,
    status: "Loading details...",
    fullyLoaded: false,
  };
}
