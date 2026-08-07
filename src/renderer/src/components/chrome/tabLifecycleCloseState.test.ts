import { describe, expect, it } from "vitest";
import type { BrowseTabState, ConnectionId, ObjectRow, TabId } from "../../../../shared/types.js";
import { INITIAL_OBJECT_PAGE_STATE } from "../../state/objectPageStore.js";
import { STALE_TAB_LIFECYCLE_STATUS } from "./tabLifecycleActionTypes.js";
import {
  closedActiveTabObjectPageState,
  closeTabFailureStatus,
  isStaleCloseResponse,
  staleTabLifecycleObjectPageState,
} from "./tabLifecycleCloseState.js";

const connectionId = "connection-1" as ConnectionId;
const tabId = "tab-1" as TabId;

const row: ObjectRow = {
  displayName: "manifest.json",
  id: "object:manifest.json",
  key: "manifest.json",
  type: "object",
};

describe("tabLifecycleCloseState", () => {
  it("formats close failures for object-page status", () => {
    expect(closeTabFailureStatus(new Error("State store unavailable."))).toBe(
      "Close tab failed: State store unavailable.",
    );
  });

  it("accepts the original tab and the response successor while rejecting unrelated changes", () => {
    const activeBeforeClose = tab({ bucket: "example-backups" });
    const responseSuccessor = tab({ id: "tab-successor" as TabId, bucket: "logs" });
    const source = {
      tabId: activeBeforeClose.id,
      connectionId,
      bucket: "example-backups",
      prefix: "",
    };

    expect(
      isStaleCloseResponse({
        activeAfterClose: tab({ bucket: "example-backups" }),
        activeBeforeClose,
        closingActiveTab: true,
        responseActiveTab: responseSuccessor,
        source,
      }),
    ).toBe(false);
    expect(
      isStaleCloseResponse({
        activeAfterClose: responseSuccessor,
        activeBeforeClose,
        closingActiveTab: true,
        responseActiveTab: responseSuccessor,
        source,
      }),
    ).toBe(false);
    expect(
      isStaleCloseResponse({
        activeAfterClose: tab({ id: "tab-unrelated" as TabId, bucket: "logs" }),
        activeBeforeClose,
        closingActiveTab: true,
        responseActiveTab: responseSuccessor,
        source,
      }),
    ).toBe(true);
    expect(
      isStaleCloseResponse({
        activeAfterClose: { ...responseSuccessor, prefix: "newer/" },
        activeBeforeClose,
        closingActiveTab: true,
        responseActiveTab: responseSuccessor,
        source,
      }),
    ).toBe(true);
    expect(
      isStaleCloseResponse({
        activeAfterClose: tab({ bucket: "logs" }),
        activeBeforeClose,
        closingActiveTab: true,
        responseActiveTab: responseSuccessor,
        source,
      }),
    ).toBe(true);
    expect(
      isStaleCloseResponse({
        activeAfterClose: undefined,
        activeBeforeClose,
        closingActiveTab: true,
        responseActiveTab: responseSuccessor,
        source: undefined,
      }),
    ).toBe(false);
  });

  it("detects stale inactive close responses when the active tab changed", () => {
    const activeBeforeClose = tab({ id: "tab-active" as TabId });

    expect(
      isStaleCloseResponse({
        activeAfterClose: tab({ id: activeBeforeClose.id }),
        activeBeforeClose,
        closingActiveTab: false,
      }),
    ).toBe(false);
    expect(
      isStaleCloseResponse({
        activeAfterClose: tab({ id: "tab-next" as TabId }),
        activeBeforeClose,
        closingActiveTab: false,
      }),
    ).toBe(true);
  });

  it("builds stale and closed-active object-page states", () => {
    const current = {
      ...INITIAL_OBJECT_PAGE_STATE,
      loading: true,
      rows: [row],
      status: "Closing tab.",
    };

    expect(staleTabLifecycleObjectPageState(current)).toEqual({
      ...current,
      loading: false,
      status: STALE_TAB_LIFECYCLE_STATUS,
    });
    expect(closedActiveTabObjectPageState(undefined)).toEqual({
      fullyLoaded: false,
      isTruncated: false,
      loading: false,
      rows: [],
      status: "Choose a connection.",
    });
    expect(closedActiveTabObjectPageState(connectionShellTab()).status).toBe("Choose a bucket.");
    expect(closedActiveTabObjectPageState(tab({ bucket: "example-backups" })).status).toBe(
      "Refresh to load.",
    );
  });
});

function tab(patch: Partial<BrowseTabState> = {}): BrowseTabState {
  return {
    id: tabId,
    connectionId,
    bucket: "example-backups",
    prefix: "",
    filterText: "",
    selectedKeys: [],
    loaded: false,
    ...patch,
  };
}

function connectionShellTab(): BrowseTabState {
  return {
    id: "tab-shell" as TabId,
    connectionId,
    prefix: "",
    filterText: "",
    selectedKeys: [],
    loaded: false,
  };
}
