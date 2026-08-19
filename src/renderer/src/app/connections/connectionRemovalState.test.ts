import { describe, expect, it } from "vitest";
import {
  appStateWithClearedActiveTab,
  clearedConnectionObjectPage,
  clearedConnectionSelectionPatch,
} from "./connectionRemovalActiveCleanupActions.js";
import {
  type ConnectionRemovalFollowUp,
  type ConnectionRemovalFollowUpInput,
  connectionRemovalFollowUp,
} from "./connectionRemovalConfirmationActions.js";
import {
  appState,
  connection,
  connectionId,
  fallbackConnectionId,
  inactiveTabId,
  source,
  tab,
} from "./connectionRemovalStateTestHelpers.js";

describe("connectionRemovalFollowUp", () => {
  it.each<{
    name: string;
    input: ConnectionRemovalFollowUpInput;
    expected: ConnectionRemovalFollowUp;
  }>([
    {
      name: "selects a fallback when a sourced active removal has remaining connections",
      input: {
        activeTab: tab(),
        connections: [connection(fallbackConnectionId)],
        removedConnectionId: connectionId,
        source: source(),
      },
      expected: { kind: "select-fallback", connectionId: fallbackConnectionId },
    },
    {
      name: "clears active selection when a sourced active removal has no fallback",
      input: {
        activeTab: tab(),
        connections: [],
        removedConnectionId: connectionId,
        source: source(),
      },
      expected: { kind: "clear-active" },
    },
    {
      name: "leaves current context when the sourced active tab moved on",
      input: {
        activeTab: tab({ prefix: "archive/" }),
        connections: [connection(fallbackConnectionId)],
        removedConnectionId: connectionId,
        source: source(),
      },
      expected: { kind: "leave-current" },
    },
    {
      name: "leaves current context when the removed connection was not active",
      input: {
        activeTab: tab({ connectionId: fallbackConnectionId }),
        connections: [],
        removedConnectionId: connectionId,
      },
      expected: { kind: "leave-current" },
    },
    {
      name: "uses the active tab for unsourced active removals with a fallback",
      input: {
        activeTab: tab(),
        connections: [connection(fallbackConnectionId)],
        removedConnectionId: connectionId,
      },
      expected: { kind: "select-fallback", connectionId: fallbackConnectionId },
    },
    {
      name: "uses the active tab for unsourced active removals without a fallback",
      input: {
        activeTab: tab(),
        connections: [],
        removedConnectionId: connectionId,
      },
      expected: { kind: "clear-active" },
    },
  ])("$name", ({ input, expected }) => {
    expect(connectionRemovalFollowUp(input)).toEqual(expected);
  });
});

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
