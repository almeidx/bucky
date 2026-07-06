import { describe, expect, it } from "vitest";
import { connectionRemovalFollowUp } from "./connectionRemovalState.js";
import {
  connection,
  connectionId,
  fallbackConnectionId,
  source,
  tab,
} from "./connectionRemovalStateTestHelpers.js";

describe("connectionRemovalFollowUp", () => {
  it("selects a fallback when a sourced active removal has remaining connections", () => {
    expect(
      connectionRemovalFollowUp({
        activeTab: tab(),
        connections: [connection(fallbackConnectionId)],
        removedConnectionId: connectionId,
        source: source(),
      }),
    ).toEqual({ kind: "select-fallback", connectionId: fallbackConnectionId });
  });

  it("clears active selection when a sourced active removal has no fallback", () => {
    expect(
      connectionRemovalFollowUp({
        activeTab: tab(),
        connections: [],
        removedConnectionId: connectionId,
        source: source(),
      }),
    ).toEqual({ kind: "clear-active" });
  });

  it("leaves current context for stale sourced and inactive removals", () => {
    expect(
      connectionRemovalFollowUp({
        activeTab: tab({ prefix: "archive/" }),
        connections: [connection(fallbackConnectionId)],
        removedConnectionId: connectionId,
        source: source(),
      }),
    ).toEqual({ kind: "leave-current" });
    expect(
      connectionRemovalFollowUp({
        activeTab: tab({ connectionId: fallbackConnectionId }),
        connections: [],
        removedConnectionId: connectionId,
      }),
    ).toEqual({ kind: "leave-current" });
  });

  it("uses the active tab for unsourced active removal decisions", () => {
    expect(
      connectionRemovalFollowUp({
        activeTab: tab(),
        connections: [connection(fallbackConnectionId)],
        removedConnectionId: connectionId,
      }),
    ).toEqual({ kind: "select-fallback", connectionId: fallbackConnectionId });
    expect(
      connectionRemovalFollowUp({
        activeTab: tab(),
        connections: [],
        removedConnectionId: connectionId,
      }),
    ).toEqual({ kind: "clear-active" });
  });
});
