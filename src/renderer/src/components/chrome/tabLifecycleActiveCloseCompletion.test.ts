import { describe, expect, it, vi } from "vitest";
import type { BrowseTabState, ConnectionId, TabId } from "../../../../shared/types.js";
import {
  completeActiveTabClose,
  type TabLifecycleActiveCloseCompletionOptions,
} from "./tabLifecycleActiveCloseCompletion.js";

const connectionId = "connection-1" as ConnectionId;

describe("tabLifecycleActiveCloseCompletion", () => {
  it("clears active-tab detail state and resets to the empty shell without a next tab", async () => {
    const options = createOptions();

    await completeActiveTabClose(undefined, options);

    expect(options.cleanupActions.clearInspectorDetails).toHaveBeenCalledOnce();
    expect(options.setPreview).toHaveBeenCalledWith(undefined);
    expect(options.focusActions.setSelectedIndexAnchor).toHaveBeenCalledWith(undefined);
    expect(options.focusActions.setFocusedRowId).toHaveBeenCalledWith(undefined);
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

  it("loads buckets and shows a connection shell when the next tab has no bucket", async () => {
    const options = createOptions();
    const next = connectionShellTab();

    await completeActiveTabClose(next, options);

    expect(options.loadBuckets).toHaveBeenCalledWith(connectionId, {
      source: { tabId: next.id, connectionId },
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

  it("loads buckets and refreshes the prefix when the next tab has a bucket", async () => {
    const options = createOptions();
    const next = bucketTab();

    await completeActiveTabClose(next, options);

    expect(options.loadBuckets).toHaveBeenCalledWith(connectionId, {
      source: { tabId: next.id, connectionId },
    });
    expect(options.refreshPrefix).toHaveBeenCalledWith(next);
    expect(options.setObjectPage).not.toHaveBeenCalled();
  });
});

function createOptions(): TabLifecycleActiveCloseCompletionOptions {
  return {
    cleanupActions: {
      clearBrowserSelection: vi.fn<() => void>(),
      clearInspectorDetails: vi.fn<() => void>(),
    },
    focusActions: {
      setFocusedRowId:
        vi.fn<TabLifecycleActiveCloseCompletionOptions["focusActions"]["setFocusedRowId"]>(),
      setSelectedIndexAnchor:
        vi.fn<TabLifecycleActiveCloseCompletionOptions["focusActions"]["setSelectedIndexAnchor"]>(),
    },
    loadBuckets: vi.fn<TabLifecycleActiveCloseCompletionOptions["loadBuckets"]>(
      async () => undefined,
    ),
    refreshPrefix: vi.fn<TabLifecycleActiveCloseCompletionOptions["refreshPrefix"]>(
      async () => undefined,
    ),
    setBuckets: vi.fn<TabLifecycleActiveCloseCompletionOptions["setBuckets"]>(),
    setObjectPage: vi.fn<TabLifecycleActiveCloseCompletionOptions["setObjectPage"]>(),
    setPreview: vi.fn<TabLifecycleActiveCloseCompletionOptions["setPreview"]>(),
  };
}

function connectionShellTab(): BrowseTabState {
  return {
    id: "tab-shell" as TabId,
    connectionId,
    prefix: "",
    filterText: "",
    selectedKeys: [],
    loaded: false,
  };
}

function bucketTab(): BrowseTabState {
  return {
    ...connectionShellTab(),
    bucket: "example-backups",
  };
}
