import { describe, expect, it } from "vitest";
import { STALE_PREFIX_NAVIGATION_STATUS } from "./browserNavigationState.js";
import {
  connectionId,
  createHarness,
  objectRow,
  prefixRow,
  source,
  tab,
} from "./browserNavigationActionsTestHelpers.js";

describe("browserNavigationActions row opening", () => {
  it("opens prefix rows through navigation and object rows through inspector loading", async () => {
    const harness = createHarness({
      activeTab: tab({ prefix: "" }),
    });

    await harness.actions.openRow(prefixRow("configs/"));
    await harness.actions.openRow(objectRow("configs/manifest.json"));

    expect(harness.updateNavigationState).toHaveBeenCalledWith(
      source(""),
      expect.objectContaining({ prefix: "configs/", loaded: false }),
      "Navigation update failed",
    );
    expect(harness.updateNavigationState).toHaveBeenCalledTimes(1);
    expect(harness.refreshPrefix).toHaveBeenCalledWith(
      expect.objectContaining({ prefix: "configs/" }),
      {
        source: source("configs/"),
        staleStatus: STALE_PREFIX_NAVIGATION_STATUS,
      },
    );
    expect(harness.clearBrowserSelection).toHaveBeenCalledOnce();
    expect(harness.loadInspector).toHaveBeenCalledWith("configs/manifest.json", true);
  });

  it("opens prefix rows in fresh tabs without carrying the source view state", async () => {
    const currentTab = tab({
      prefix: "",
      filterText: "config",
      selectedKeys: ["manifest.json"],
      selectedRowIds: ["object:manifest.json"],
      historyBack: [{ connectionId, bucket: "archive", prefix: "old/" }],
    });
    const harness = createHarness({ activeTab: currentTab });

    await harness.actions.openFolderInNewTab(prefixRow("configs/"));

    expect(harness.updateNavigationState).toHaveBeenCalledWith(
      source(""),
      expect.objectContaining({
        bucket: "example-backups",
        connectionId,
        filterText: "",
        historyBack: [],
        historyForward: [],
        loaded: false,
        prefix: "configs/",
        selectedKeys: [],
        selectedRowIds: [],
      }),
      "Open folder in new tab failed",
    );
    const target = harness.updateNavigationState.mock.calls[0]?.[1];
    expect(target?.id).not.toBe(currentTab.id);
    expect(harness.refreshPrefix).toHaveBeenCalledWith(target, {
      source: expect.objectContaining({ prefix: "configs/" }),
      staleStatus: STALE_PREFIX_NAVIGATION_STATUS,
    });
    expect(harness.clearBrowserSelection).toHaveBeenCalledOnce();
  });

  it("ignores new-tab requests for object rows", async () => {
    const harness = createHarness();

    await harness.actions.openFolderInNewTab(objectRow());

    expect(harness.updateNavigationState).not.toHaveBeenCalled();
    expect(harness.refreshPrefix).not.toHaveBeenCalled();
    expect(harness.clearBrowserSelection).not.toHaveBeenCalled();
  });
});
