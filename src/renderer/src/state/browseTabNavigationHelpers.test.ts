import { describe, expect, it } from "vitest";
import type { BrowseLocation, BrowseTabState, ConnectionId, TabId } from "../../../shared/types.js";
import {
  historyForDestination,
  historyMouseDirection,
  isHistoryMouseButton,
  shellStatusForTab,
  trimNavigationHistory,
} from "./browseTabNavigationHelpers.js";

const connectionId = "connection-1" as ConnectionId;
const tabId = "tab-1" as TabId;

describe("browseTabNavigationHelpers", () => {
  it("identifies browser history mouse buttons and directions", () => {
    expect(isHistoryMouseButton(3)).toBe(true);
    expect(isHistoryMouseButton(4)).toBe(true);
    expect(isHistoryMouseButton(1)).toBe(false);
    expect(historyMouseDirection(3)).toBe("back");
    expect(historyMouseDirection(4)).toBe("forward");
    expect(historyMouseDirection(1)).toBeUndefined();
  });

  it("builds same-bucket navigation history and trims older entries", () => {
    const tab = makeTab({
      prefix: "current/",
      historyBack: Array.from({ length: 50 }, (_, index) => ({
        connectionId,
        bucket: "example-backups",
        prefix: `old-${index}/`,
      })),
      historyForward: [{ connectionId, bucket: "example-backups", prefix: "future/" }],
    });

    const history = historyForDestination(tab, {
      connectionId,
      bucket: "example-backups",
      prefix: "next/",
    });

    expect(history.historyForward).toEqual([]);
    expect(history.historyBack).toHaveLength(50);
    expect(history.historyBack?.[0]?.prefix).toBe("old-1/");
    expect(history.historyBack?.at(-1)).toEqual({
      connectionId,
      bucket: "example-backups",
      prefix: "current/",
    });
  });

  it("preserves history for the same prefix and resets it across buckets", () => {
    const historyBack: BrowseLocation[] = [
      { connectionId, bucket: "example-backups", prefix: "old/" },
    ];
    const historyForward: BrowseLocation[] = [
      { connectionId, bucket: "example-backups", prefix: "future/" },
    ];
    const tab = makeTab({ prefix: "current/", historyBack, historyForward });

    expect(
      historyForDestination(tab, {
        connectionId,
        bucket: "example-backups",
        prefix: "current/",
      }),
    ).toEqual({ historyBack, historyForward });
    expect(
      historyForDestination(tab, {
        connectionId,
        bucket: "archive",
        prefix: "current/",
      }),
    ).toEqual({ historyBack: [], historyForward: [] });
  });

  it("trims navigation history to the most recent fifty entries", () => {
    const history = Array.from({ length: 55 }, (_, index) => ({
      connectionId,
      bucket: "example-backups",
      prefix: `${index}/`,
    }));

    expect(trimNavigationHistory(history).map((item) => item.prefix)).toEqual(
      Array.from({ length: 50 }, (_, index) => `${index + 5}/`),
    );
  });

  it("summarizes shell status for incomplete tabs", () => {
    expect(shellStatusForTab()).toBe("Choose a connection.");
    expect(shellStatusForTab(makeTab({ connectionId: undefined, bucket: undefined }))).toBe(
      "Choose a connection.",
    );
    expect(shellStatusForTab(makeTab({ bucket: undefined }))).toBe("Choose a bucket.");
    expect(shellStatusForTab(makeTab())).toBe("Refresh to load.");
  });
});

function makeTab(patch: Partial<BrowseTabState> = {}): BrowseTabState {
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
