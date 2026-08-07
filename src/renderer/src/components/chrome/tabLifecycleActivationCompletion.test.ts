import { describe, expect, it, vi } from "vitest";
import type { BrowseTabState, ConnectionId, TabId } from "../../../../shared/types.js";
import { STALE_TAB_ACTIVATION_STATUS } from "./tabLifecycleActionTypes.js";
import {
  completeTabActivation,
  type TabLifecycleActivationCompletionOptions,
} from "./tabLifecycleActivationCompletion.js";

const connectionId = "connection-1" as ConnectionId;

describe("tabLifecycleActivationCompletion", () => {
  it("clears detail state and resets to the empty shell without a connection", async () => {
    const options = createOptions();
    const target = tab({ connectionId: undefined });

    await completeTabActivation(target, options);

    expect(options.cleanupActions.clearInspectorDetails).toHaveBeenCalledOnce();
    expect(options.setPreview).toHaveBeenCalledWith(undefined);
    expect(options.focusActions.setSelectedIndexAnchor).toHaveBeenCalledWith(undefined);
    expect(options.focusActions.setFocusedRowId).toHaveBeenCalledWith(undefined);
    expect(options.closeContextMenus).toHaveBeenCalledOnce();
    expect(options.setBuckets).toHaveBeenCalledWith([]);
    expect(options.loadBuckets).not.toHaveBeenCalled();
    expect(options.refreshPrefix).not.toHaveBeenCalled();
    expect(options.setObjectPage).toHaveBeenCalledWith({
      fullyLoaded: false,
      isTruncated: false,
      loading: false,
      rows: [],
      status: "Choose a connection.",
    });
  });

  it("loads buckets and shows a connection shell when the target has no bucket", async () => {
    const options = createOptions();
    const target = tab({ bucket: undefined });

    await completeTabActivation(target, options);

    expect(options.loadBuckets).toHaveBeenCalledWith(connectionId, {
      source: { tabId: target.id, connectionId },
    });
    expect(options.setBuckets).not.toHaveBeenCalled();
    expect(options.refreshPrefix).not.toHaveBeenCalled();
    expect(options.setObjectPage).toHaveBeenCalledWith({
      fullyLoaded: false,
      isTruncated: false,
      loading: false,
      rows: [],
      status: "Choose a bucket.",
    });
  });

  it("loads buckets and refreshes the prefix when the target has a bucket", async () => {
    const options = createOptions();
    const target = tab({ bucket: "example-backups", prefix: "logs/" });

    await completeTabActivation(target, options);

    expect(options.loadBuckets).toHaveBeenCalledWith(connectionId, {
      source: { tabId: target.id, connectionId },
    });
    expect(options.refreshPrefix).toHaveBeenCalledWith(target, {
      restoreSelection: true,
      source: {
        tabId: target.id,
        connectionId,
        bucket: "example-backups",
        prefix: "logs/",
      },
      staleStatus: STALE_TAB_ACTIVATION_STATUS,
    });
    expect(options.setObjectPage).toHaveBeenCalledWith({
      fullyLoaded: false,
      isTruncated: false,
      loading: true,
      rows: [],
      status: "Loading prefix.",
    });
  });

  it("keeps normal refresh selection semantics for tabs loaded in this session", async () => {
    const options = createOptions();
    const target = tab({ bucket: "example-backups", loaded: true });

    await completeTabActivation(target, options);

    expect(options.refreshPrefix).toHaveBeenCalledWith(
      target,
      expect.objectContaining({ restoreSelection: false }),
    );
  });
});

function createOptions(): TabLifecycleActivationCompletionOptions {
  return {
    cleanupActions: {
      clearBrowserSelection: vi.fn<() => void>(),
      clearInspectorDetails: vi.fn<() => void>(),
    },
    closeContextMenus: vi.fn<TabLifecycleActivationCompletionOptions["closeContextMenus"]>(),
    focusActions: {
      setFocusedRowId:
        vi.fn<TabLifecycleActivationCompletionOptions["focusActions"]["setFocusedRowId"]>(),
      setSelectedIndexAnchor:
        vi.fn<TabLifecycleActivationCompletionOptions["focusActions"]["setSelectedIndexAnchor"]>(),
    },
    loadBuckets: vi.fn<TabLifecycleActivationCompletionOptions["loadBuckets"]>(
      async () => undefined,
    ),
    refreshPrefix: vi.fn<TabLifecycleActivationCompletionOptions["refreshPrefix"]>(
      async () => undefined,
    ),
    setBuckets: vi.fn<TabLifecycleActivationCompletionOptions["setBuckets"]>(),
    setObjectPage: vi.fn<TabLifecycleActivationCompletionOptions["setObjectPage"]>(),
    setPreview: vi.fn<TabLifecycleActivationCompletionOptions["setPreview"]>(),
  };
}

function tab(patch: Partial<BrowseTabState> = {}): BrowseTabState {
  return {
    bucket: "example-backups",
    connectionId,
    filterText: "",
    id: "tab-1" as TabId,
    loaded: false,
    prefix: "",
    selectedKeys: [],
    ...patch,
  };
}
