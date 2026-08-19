import { act, waitFor } from "@testing-library/react";
import { expect, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import type { AppState, RendererSnapshot } from "../../../../../shared/types.js";
import {
  makeActiveTabSwitchSnapshot,
  makeState,
  renderWithMockApi,
} from "../../../test/appTestHarness.js";

export const tabActivationChangedMessage =
  "Tab activation changed. Select the tab again to load it.";

export async function renderWithSnapshotSwitch(apiOverrides: Partial<BuckyApi> = {}): Promise<{
  api: BuckyApi;
  initialState: AppState;
  switchActiveTab: () => Promise<void>;
}> {
  let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
  const initialState = makeState();
  const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
  const { api } = await renderWithMockApi({
    appState: initialState,
    api: {
      ...apiOverrides,
      onSnapshotChanged: vi.fn<BuckyApi["onSnapshotChanged"]>((callback) => {
        pushSnapshot = callback;
        return () => undefined;
      }),
    },
  });

  return {
    api,
    initialState,
    switchActiveTab: async () => {
      await waitFor(() => expect(pushSnapshot).toBeDefined());
      act(() => {
        pushSnapshot?.(switchedSnapshot);
      });
    },
  };
}
