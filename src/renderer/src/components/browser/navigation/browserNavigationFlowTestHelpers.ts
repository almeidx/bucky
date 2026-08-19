import { act, waitFor } from "@testing-library/react";
import { expect, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import type { AppState, BrowseTabState, RendererSnapshot } from "../../../../../shared/types.js";
import {
  connectionId,
  makeActiveTabSwitchSnapshot,
  makeState,
  renderWithMockApi,
} from "../../../test/appTestHarness.js";

export type ListPrefix = BuckyApi["listPrefix"];
export type ListPrefixRequest = Parameters<ListPrefix>[0];
export type ListPrefixResult = Awaited<ReturnType<ListPrefix>>;
export type ListPrefixMock = ReturnType<typeof parentNavigationListPrefix>;

export function parentNavigationState(selectedKey = "configs/database/item.json"): AppState {
  return makeState({
    prefix: "configs/database/",
    selectedKeys: [selectedKey],
    sort: { column: "name", direction: "desc", complete: true },
    loaded: true,
  });
}

export function parentNavigationListPrefix() {
  return vi.fn<ListPrefix>(async (request) => parentNavigationResult(request));
}

export function parentNavigationResult(request: ListPrefixRequest): ListPrefixResult {
  return {
    bucket: request.bucket,
    prefix: request.prefix,
    rows: [
      {
        id: `object:${request.prefix}item.json`,
        type: "object",
        key: `${request.prefix}item.json`,
        displayName: `${request.prefix || "root-"}item.json`,
        size: 128,
      },
    ],
    isTruncated: false,
    loadedCount: 1,
    statusMessage: "End of prefix.",
  };
}

export function parentNavigationTargetState(state: AppState): AppState {
  return {
    ...state,
    tabs: [parentNavigationTargetTab(state.tabs[0]!)],
  };
}

export function parentNavigationTargetTab(tab: BrowseTabState): BrowseTabState {
  return {
    ...tab,
    prefix: "configs/",
    sort: undefined,
    selectedKeys: [],
    selectedRowIds: [],
    loaded: false,
    historyBack: [
      {
        connectionId,
        bucket: "example-backups",
        prefix: "configs/database/",
      },
    ],
    historyForward: [],
  };
}

export async function renderParentNavigationWithSnapshotControl(
  state: AppState,
  listPrefix: ListPrefixMock,
): Promise<{ api: BuckyApi; switchActiveTab(): void }> {
  let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
  const switchedSnapshot = makeActiveTabSwitchSnapshot(state);
  const { api } = await renderWithMockApi({
    appState: state,
    api: {
      listPrefix,
      onSnapshotChanged: vi.fn<BuckyApi["onSnapshotChanged"]>((callback) => {
        pushSnapshot = callback;
        return () => undefined;
      }),
    },
  });
  await waitFor(() =>
    expect(listPrefix).toHaveBeenCalledWith(
      expect.objectContaining({ prefix: "configs/database/" }),
    ),
  );
  await waitFor(() => expect(api.updateTab).toHaveBeenCalled());
  await waitFor(() => expect(pushSnapshot).toBeDefined());
  vi.mocked(api.updateTab).mockClear();
  listPrefix.mockClear();

  return {
    api,
    switchActiveTab(): void {
      act(() => {
        pushSnapshot?.(switchedSnapshot);
      });
    },
  };
}
