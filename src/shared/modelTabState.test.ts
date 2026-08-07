import { describe, expect, it } from "vitest";
import type { AppState, BrowseTabState, TabId } from "./types.js";
import { appStateAfterTabClose } from "./modelTabState.js";

describe("appStateAfterTabClose", () => {
  it("selects the next adjacent tab when closing an active middle tab", () => {
    const state = stateWithTabs("second");

    const next = appStateAfterTabClose(state, id("second"));

    expect(next.activeTabId).toBe(id("third"));
    expect(next.tabs.map((tab) => tab.id)).toEqual([id("first"), id("third")]);
  });

  it("selects the previous adjacent tab when closing the active final tab", () => {
    const state = stateWithTabs("third");

    const next = appStateAfterTabClose(state, id("third"));

    expect(next.activeTabId).toBe(id("second"));
  });

  it("creates a fresh blank tab when closing the final remaining tab", () => {
    const onlyTab = tab("only");
    const state = stateWithTabs("only", [onlyTab]);

    const next = appStateAfterTabClose(state, onlyTab.id);

    expect(next.tabs).toHaveLength(1);
    expect(next.tabs[0]).toMatchObject({
      prefix: "",
      filterText: "",
      selectedKeys: [],
      selectedRowIds: [],
      loaded: false,
    });
    expect(next.tabs[0]?.id).not.toBe(onlyTab.id);
    expect(next.activeTabId).toBe(next.tabs[0]?.id);
  });

  it("keeps the active tab stable when closing an inactive tab", () => {
    const state = stateWithTabs("second");

    const next = appStateAfterTabClose(state, id("first"));

    expect(next.activeTabId).toBe(id("second"));
  });

  it("returns the original state for an unknown tab", () => {
    const state = stateWithTabs("first");

    expect(appStateAfterTabClose(state, id("missing"))).toBe(state);
  });
});

function stateWithTabs(
  active: string,
  tabs = [tab("first"), tab("second"), tab("third")],
): AppState {
  return {
    schemaVersion: 1,
    activeTabId: id(active),
    tabs,
    layout: {
      inspectorOpen: true,
      transferDrawerOpen: true,
      diagnosticsOpen: false,
    },
    recentReports: [],
  };
}

function tab(value: string): BrowseTabState {
  return {
    id: id(value),
    prefix: "",
    filterText: "",
    selectedKeys: [],
    selectedRowIds: [],
    loaded: false,
    historyBack: [],
    historyForward: [],
  };
}

function id(value: string): TabId {
  return `tab-${value}` as TabId;
}
