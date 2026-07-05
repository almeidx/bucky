import { describe, expect, it } from "vitest";
import {
  appState,
  bucketSwitchResult,
  connectionId,
  objectPage,
  tab,
  tabId,
} from "./directJumpRunnerTestFixtures.js";

describe("directJumpRunnerTestFixtures", () => {
  it("keeps tab and app-state fixture contracts stable", () => {
    expect(connectionId).toBe("connection-1");
    expect(tabId).toBe("tab-1");

    const active = tab({ prefix: "archive/" });

    expect(active).toMatchObject({
      id: tabId,
      connectionId,
      bucket: "example-backups",
      prefix: "archive/",
      loaded: true,
    });
    expect(appState(active)).toMatchObject({
      activeTabId: tabId,
      tabs: [active],
      layout: {
        inspectorOpen: false,
        transferDrawerOpen: false,
        diagnosticsOpen: false,
      },
    });
  });

  it("keeps direct-jump result and object-page fixture contracts stable", () => {
    expect(bucketSwitchResult()).toMatchObject({
      bucket: "logs",
      prefix: "",
      treatedAs: "prefix",
      rows: {
        bucket: "logs",
        prefix: "",
        rows: [
          {
            id: "object:manifest.json",
            type: "object",
            key: "manifest.json",
            displayName: "manifest.json",
          },
        ],
        isTruncated: false,
        loadedCount: 1,
        statusMessage: "End of prefix.",
      },
    });
    expect(objectPage()).toEqual({
      rows: [],
      isTruncated: false,
      loading: false,
      status: "Ready.",
      fullyLoaded: true,
    });
  });
});
