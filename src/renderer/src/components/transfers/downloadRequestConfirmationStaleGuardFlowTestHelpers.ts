import { act, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { expect, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type { RendererSnapshot } from "../../../../shared/types.js";
import {
  makeActiveTabSwitchSnapshot,
  makeState,
  renderWithMockApi,
} from "../../test/appTestHarness.js";

export const STALE_DOWNLOAD_SELECTION_STATUS =
  "Download selection changed. Select the items again to start a download.";

type RenderOptions = NonNullable<Parameters<typeof renderWithMockApi>[0]>;

type DownloadConfirmationStaleHarness = {
  api: BuckyApi;
  user: ReturnType<typeof userEvent.setup>;
  switchActiveTab: () => Promise<void>;
};

export async function renderDownloadConfirmationStaleHarness(
  options: RenderOptions = {},
): Promise<DownloadConfirmationStaleHarness> {
  let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
  const initialState = options.appState ?? makeState(options.state);
  const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
  const { api } = await renderWithMockApi({
    ...options,
    appState: initialState,
    api: {
      ...options.api,
      onSnapshotChanged: vi.fn<BuckyApi["onSnapshotChanged"]>((callback) => {
        pushSnapshot = callback;
        return () => undefined;
      }),
    },
  });

  return {
    api,
    user: userEvent.setup(),
    switchActiveTab: async () => {
      await waitFor(() => expect(pushSnapshot).toBeDefined());
      act(() => {
        pushSnapshot?.(switchedSnapshot);
      });
    },
  };
}

export async function expectDownloadDialogClosedWithStaleStatus(): Promise<void> {
  await screen.findByText(STALE_DOWNLOAD_SELECTION_STATUS);
  expect(screen.queryByRole("dialog", { name: "Download dialog" })).toBeNull();
}
