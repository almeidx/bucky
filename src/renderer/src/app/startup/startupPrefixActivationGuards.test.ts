import { describe, expect, it, vi } from "vitest";
import type { BrowseTabState } from "../../../../shared/types.js";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import {
  isStartupPrefixSourceActive,
  isStartupPrefixSourceActiveInState,
  showStaleStartupPrefixStatus,
  startupPrefixSourceFromTab,
} from "./startupPrefixActivationGuards.js";
import { connection, objectPage, snapshot, tab } from "./startupPrefixStateTestHelpers.js";
import { stateWithTab } from "./startupPrefixRunnerTestFixtures.js";

describe("startup prefix activation guards", () => {
  it("derives startup sources from active bucket tabs", () => {
    expect(startupPrefixSourceFromTab(tab())).toEqual({
      tabId: "tab-1",
      connectionId: "connection-1",
      bucket: "example-backups",
      prefix: "logs/",
    });
    expect(startupPrefixSourceFromTab(tab({ bucket: undefined }))).toBeUndefined();
    expect(startupPrefixSourceFromTab(tab({ connectionId: undefined }))).toBeUndefined();
  });

  it("checks source freshness against the latest active tab and persisted state", () => {
    const source = startupPrefixSourceFromTab(tab());
    const latestActiveTab = vi.fn<() => BrowseTabState>(() => tab());
    const next = snapshot([connection()]);

    expect(isStartupPrefixSourceActive(latestActiveTab, undefined)).toBe(true);
    expect(isStartupPrefixSourceActive(latestActiveTab, source)).toBe(true);
    latestActiveTab.mockReturnValue(tab({ prefix: "archive/" }));
    expect(isStartupPrefixSourceActive(latestActiveTab, source)).toBe(false);
    expect(isStartupPrefixSourceActiveInState(stateWithTab(next, tab()), source)).toBe(true);
    expect(
      isStartupPrefixSourceActiveInState(stateWithTab(next, tab({ prefix: "archive/" })), source),
    ).toBe(false);
  });

  it("writes stale startup prefix status without dropping the existing page", () => {
    let page = objectPage();
    const setObjectPage = vi.fn<(update: ObjectPageUpdater) => void>((update) => {
      page = typeof update === "function" ? update(page) : update;
    });

    showStaleStartupPrefixStatus({ setObjectPage });

    expect(page).toEqual({
      ...objectPage(),
      loading: false,
      status: "Tab activation changed. Select the tab again to load it.",
    });
  });
});
