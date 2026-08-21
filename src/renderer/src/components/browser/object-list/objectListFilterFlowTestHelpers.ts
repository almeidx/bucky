import { screen } from "@testing-library/react";
import { vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import type { AppState, RendererSnapshot } from "../../../../../shared/types.js";
import {
  makeActiveTabSwitchSnapshot,
  makeState,
  renderWithMockApi,
} from "../../../test/appTestHarness.js";

export async function renderPendingFilterUpdate() {
  let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
  const filterUpdate = Promise.withResolvers<AppState>();
  const initialState = makeState();
  const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
  const result = await renderWithMockApi({
    appState: initialState,
    api: {
      onSnapshotChanged: vi.fn<BuckyApi["onSnapshotChanged"]>((callback) => {
        pushSnapshot = callback;
        return () => undefined;
      }),
    },
  });
  await screen.findByText("manifest.json");
  vi.mocked(result.api.updateTab).mockClear();
  vi.mocked(result.api.updateTab).mockImplementationOnce(() => filterUpdate.promise);
  return {
    ...result,
    filterUpdate,
    initialState,
    pushSnapshot: () => pushSnapshot,
    switchedSnapshot,
  };
}
