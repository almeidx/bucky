import { describe, expect, it } from "vitest";
import {
  appStateWithClearedActiveTab,
  clearedConnectionObjectPage,
  clearedConnectionSelectionPatch,
} from "./connectionRemovalState.js";
import { appState, inactiveTabId, tab } from "./connectionRemovalStateTestHelpers.js";

describe("connection removal cleanup state", () => {
  it("builds the cleared active-tab patch and applies it only to the active tab", () => {
    const patch = clearedConnectionSelectionPatch();
    expect(patch).toEqual({
      connectionId: undefined,
      bucket: undefined,
      prefix: "",
      filterText: "",
      sort: undefined,
      selectedKeys: [],
      selectedRowIds: [],
      loaded: false,
      historyBack: [],
      historyForward: [],
    });

    expect(appStateWithClearedActiveTab(appState(), patch)).toEqual({
      ...appState(),
      tabs: [{ ...tab(), ...patch }, tab({ id: inactiveTabId, prefix: "inactive/" })],
    });
  });

  it("builds cleared object pages", () => {
    expect(clearedConnectionObjectPage("Choose a connection.")).toEqual({
      rows: [],
      isTruncated: false,
      loading: false,
      status: "Choose a connection.",
      fullyLoaded: false,
    });
  });
});
