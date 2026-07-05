import { describe, expect, it } from "vitest";
import type { BrowseTabState, ConnectionId, TabId } from "../../../../shared/types.js";
import { tabLifecycleCloseContext } from "./tabLifecycleCloseContext.js";

const connectionId = "connection-1" as ConnectionId;

describe("tabLifecycleCloseContext", () => {
  it("captures the active tab source when closing the active tab", () => {
    const tabToClose = tab({ id: "tab-active" as TabId, bucket: "example-backups" });

    expect(tabLifecycleCloseContext(tabToClose, tabToClose)).toEqual({
      activeBeforeClose: tabToClose,
      closingActiveTab: true,
      source: {
        tabId: tabToClose.id,
        connectionId,
        bucket: "example-backups",
        prefix: "",
      },
    });
  });

  it("does not capture a source when closing an inactive tab", () => {
    const tabToClose = tab({ id: "tab-inactive" as TabId });
    const activeBeforeClose = tab({ id: "tab-active" as TabId });

    expect(tabLifecycleCloseContext(tabToClose, activeBeforeClose)).toEqual({
      activeBeforeClose,
      closingActiveTab: false,
      source: undefined,
    });
  });

  it("treats missing active state as an inactive close", () => {
    const tabToClose = tab({ id: "tab-inactive" as TabId });

    expect(tabLifecycleCloseContext(tabToClose, undefined)).toEqual({
      activeBeforeClose: undefined,
      closingActiveTab: false,
      source: undefined,
    });
  });
});

function tab(patch: Partial<BrowseTabState> = {}): BrowseTabState {
  return {
    id: "tab-1" as TabId,
    connectionId,
    bucket: "example-backups",
    prefix: "",
    filterText: "",
    selectedKeys: [],
    loaded: false,
    ...patch,
  };
}
