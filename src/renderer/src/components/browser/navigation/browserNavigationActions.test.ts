import { describe, expect, it } from "vitest";
import type { ObjectPageState } from "../../../state/objectPageStore.js";
import type { BrowserNavigationActions } from "./browserNavigationActions.js";
import {
  connectionId,
  createHarness,
  objectRow,
  prefixRow,
  source,
  tab,
  tabId,
} from "./browserNavigationActionsTestHelpers.js";
import {
  failedPrefixNavigationObjectPage,
  stalePrefixNavigationObjectPage,
} from "./browserNavigationObjectPageState.js";
import { STALE_PREFIX_NAVIGATION_STATUS } from "./browserNavigationState.js";

type HarnessOptions = Parameters<typeof createHarness>[0];
type NeverCalledMock =
  | "clearBrowserSelection"
  | "loadBucketsWithVisibleBucket"
  | "refreshPrefix"
  | "updateNavigationState";

interface NavigationGuardCase {
  label: string;
  harness: HarnessOptions;
  act(actions: BrowserNavigationActions): Promise<void>;
  neverCalled: NeverCalledMock[];
  loadInspectorCalls: [string, boolean][];
}

const guardCases: NavigationGuardCase[] = [
  {
    label: "without an active loaded bucket tab",
    harness: { activeTab: undefined },
    async act(actions) {
      await actions.navigateHistory("back");
      await actions.navigateUp();
      await actions.openRow(objectRow());
    },
    neverCalled: [
      "updateNavigationState",
      "clearBrowserSelection",
      "loadBucketsWithVisibleBucket",
      "refreshPrefix",
    ],
    loadInspectorCalls: [],
  },
  {
    label: "when no history target or parent prefix is available",
    harness: { activeTab: tab({ prefix: "" }) },
    async act(actions) {
      await actions.navigateHistory("back");
      await actions.navigateHistory("forward");
      await actions.navigateUp();
    },
    neverCalled: ["updateNavigationState", "clearBrowserSelection", "refreshPrefix"],
    loadInspectorCalls: [],
  },
  {
    label: "when a bucket source cannot be built",
    harness: {
      activeTab: tab({
        bucket: undefined,
        historyBack: [{ connectionId, bucket: "example-backups", prefix: "" }],
      }),
    },
    async act(actions) {
      await actions.navigateHistory("back");
      await actions.navigateUp();
      await actions.openRow(objectRow());
    },
    neverCalled: [
      "updateNavigationState",
      "clearBrowserSelection",
      "loadBucketsWithVisibleBucket",
      "refreshPrefix",
    ],
    loadInspectorCalls: [["configs/manifest.json", true]],
  },
  {
    label: "when navigation persistence is not current",
    harness: {
      activeTab: tab({ prefix: "configs/database/" }),
      updateNavigationState: async () => false,
    },
    async act(actions) {
      await actions.navigateUp();
    },
    neverCalled: ["clearBrowserSelection", "loadBucketsWithVisibleBucket", "refreshPrefix"],
    loadInspectorCalls: [],
  },
];

describe("browserNavigationActions guards", () => {
  it.each(guardCases)(
    "does not navigate $label",
    async ({ harness: harnessOptions, act, neverCalled, loadInspectorCalls }) => {
      const harness = createHarness(harnessOptions);

      await act(harness.actions);

      for (const name of neverCalled) {
        expect(harness[name]).not.toHaveBeenCalled();
      }
      expect(harness.loadInspector.mock.calls).toEqual(loadInspectorCalls);
    },
  );
});

describe("browserNavigationActions history", () => {
  it("navigates same-bucket history without visible-bucket loading", async () => {
    const harness = createHarness({
      activeTab: tab({
        prefix: "",
        historyBack: [],
        historyForward: [{ connectionId, bucket: "example-backups", prefix: "configs/" }],
      }),
    });

    await harness.actions.navigateHistory("forward");

    expect(harness.updateNavigationState).toHaveBeenCalledWith(
      source(""),
      expect.objectContaining({
        prefix: "configs/",
        historyBack: [{ connectionId, bucket: "example-backups", prefix: "" }],
        historyForward: [],
      }),
      "Navigation update failed",
    );
    expect(harness.loadBucketsWithVisibleBucket).not.toHaveBeenCalled();
    expect(harness.refreshPrefix).toHaveBeenCalledWith(
      expect.objectContaining({ bucket: "example-backups", prefix: "configs/" }),
      {
        source: source("configs/"),
        staleStatus: STALE_PREFIX_NAVIGATION_STATUS,
      },
    );
  });

  it("navigates history across buckets and loads the visible target bucket", async () => {
    const harness = createHarness({
      activeTab: tab({
        bucket: "example-backups",
        prefix: "configs/",
        historyBack: [{ connectionId, bucket: "reports", prefix: "archive/" }],
        historyForward: [],
      }),
    });

    await harness.actions.navigateHistory("back");

    expect(harness.updateNavigationState).toHaveBeenCalledWith(
      source("configs/"),
      expect.objectContaining({
        bucket: "reports",
        prefix: "archive/",
        historyBack: [],
        historyForward: [{ connectionId, bucket: "example-backups", prefix: "configs/" }],
      }),
      "Navigation update failed",
    );
    expect(harness.loadBucketsWithVisibleBucket).toHaveBeenCalledWith(
      connectionId,
      "reports",
      "unverified",
      { source: { tabId, connectionId } },
    );
    expect(harness.refreshPrefix).toHaveBeenCalledWith(
      expect.objectContaining({ bucket: "reports", prefix: "archive/" }),
      {
        source: { ...source("archive/"), bucket: "reports" },
        staleStatus: STALE_PREFIX_NAVIGATION_STATUS,
      },
    );
  });
});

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

describe("browserNavigationObjectPageState", () => {
  it("marks stale navigation as not loading with the shared status", () => {
    expect(stalePrefixNavigationObjectPage(objectPage())).toEqual({
      ...objectPage(),
      loading: false,
      status: STALE_PREFIX_NAVIGATION_STATUS,
    });
  });

  it("labels still-active navigation failures", () => {
    expect(
      failedPrefixNavigationObjectPage(
        objectPage(),
        "Navigation update failed",
        new Error("State store unavailable."),
      ),
    ).toMatchObject({
      loading: true,
      status: "Navigation update failed: State store unavailable.",
    });
  });
});

function objectPage(): ObjectPageState {
  return {
    rows: [],
    isTruncated: false,
    loading: true,
    status: "Ready.",
    fullyLoaded: false,
  };
}
