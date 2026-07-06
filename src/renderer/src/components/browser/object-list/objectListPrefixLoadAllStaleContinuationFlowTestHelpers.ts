import { act, waitFor } from "@testing-library/react";
import { expect, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import type { ObjectRow, RendererSnapshot } from "../../../../../shared/types.js";
import {
  deferred,
  makeActiveTabSwitchSnapshot,
  makeState,
  renderWithMockApi,
} from "../../../test/appTestHarness.js";
import { loadAllResult, type ListPrefixResult } from "./objectListPrefixLoadAllFlowTestHelpers.js";

type SnapshotListener = (snapshot: RendererSnapshot) => void;

export const staleLoadAllContextMessage =
  "Load all context changed. Open the load-all action again to continue.";

export async function renderStaleLoadAllContinuationHarness({
  firstPageRows,
}: {
  firstPageRows: ObjectRow[];
}): Promise<{
  api: BuckyApi;
  listPrefix: BuckyApi["listPrefix"];
  nextPage: ReturnType<typeof deferred<ListPrefixResult>>;
  switchActiveTab: () => Promise<void>;
}> {
  let pushSnapshot: SnapshotListener | undefined;
  const nextPage = deferred<ListPrefixResult>();
  const initialState = makeState();
  const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
  const listPrefix = vi.fn<BuckyApi["listPrefix"]>(async (request) => {
    if (request.continuationToken) {
      return nextPage.promise;
    }
    return loadAllResult({
      rows: firstPageRows,
      continuationToken: "page-2",
      isTruncated: true,
      loadedCount: firstPageRows.length,
      statusMessage: "Loaded first page.",
    });
  });
  const { api } = await renderWithMockApi({
    appState: initialState,
    api: {
      listPrefix,
      onSnapshotChanged: vi.fn<BuckyApi["onSnapshotChanged"]>((callback) => {
        pushSnapshot = callback;
        return () => undefined;
      }),
    },
  });

  return {
    api,
    listPrefix,
    nextPage,
    switchActiveTab: async () => {
      await waitFor(() => expect(pushSnapshot).toBeDefined());
      act(() => {
        pushSnapshot?.(switchedSnapshot);
      });
    },
  };
}
