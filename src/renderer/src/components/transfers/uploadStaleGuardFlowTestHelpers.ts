/* oxlint-disable vitest/require-mock-type-parameters */
import { act, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { expect, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type { AppState, RendererSnapshot } from "../../../../shared/types.js";
import {
  makeActiveTabSwitchSnapshot,
  makeState,
  renderWithMockApi,
} from "../../test/appTestHarness.js";
import { uploadDialogName } from "./uploadFlowTestHelpers.js";
import { STALE_UPLOAD_TARGET_STATUS } from "./uploadStaleGuards.js";

export type ChooseUploadPathsResult = Awaited<ReturnType<BuckyApi["chooseUploadPaths"]>>;
export type StartUploadResult = Awaited<ReturnType<BuckyApi["startUpload"]>>;

type TestUser = ReturnType<typeof userEvent.setup>;

export async function renderUploadSwitchHarness(
  options: {
    api?: Partial<BuckyApi>;
    appState?: AppState;
  } = {},
): Promise<{
  api: BuckyApi;
  switchActiveTab(): Promise<void>;
  user: TestUser;
}> {
  let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
  const initialState = options.appState ?? makeState();
  const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
  const { api } = await renderWithMockApi({
    appState: initialState,
    api: {
      ...options.api,
      onSnapshotChanged: vi.fn((callback) => {
        pushSnapshot = callback;
        return () => undefined;
      }),
    },
  });
  const user = userEvent.setup();
  await screen.findByText("manifest.json");

  return {
    api,
    async switchActiveTab() {
      await waitFor(() => expect(pushSnapshot).toBeDefined());
      act(() => {
        pushSnapshot?.(switchedSnapshot);
      });
    },
    user,
  };
}

export async function expectStaleUploadStatus(): Promise<void> {
  expect(await screen.findByText(STALE_UPLOAD_TARGET_STATUS)).toBeInTheDocument();
}

export function expectUploadDialogClosed(): void {
  expect(screen.queryByRole("dialog", { name: uploadDialogName })).toBeNull();
}
