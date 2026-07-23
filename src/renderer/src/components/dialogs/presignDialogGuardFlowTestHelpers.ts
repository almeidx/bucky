import { act, screen, waitFor } from "@testing-library/react";
import { userEvent, type UserEvent } from "@testing-library/user-event";
import { expect, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type { AppState, RendererSnapshot } from "../../../../shared/types.js";
import {
  chooseInspectorAction,
  makeActiveTabSwitchSnapshot,
  makeState,
  renderWithMockApi,
  selectManifest,
} from "../../test/appTestHarness.js";

export const stalePresignSelectionMessage =
  "Presign selection changed. Select the object again to create a presigned URL.";
export const presignDialogName = "Presigned GET";

type SnapshotChanged = BuckyApi["onSnapshotChanged"];
type SnapshotCallback = Parameters<SnapshotChanged>[0];
type PresignGuardApiOverrides = Partial<Pick<BuckyApi, "headObject" | "presign">>;

export async function renderSelectedManifest(
  options: {
    api?: Partial<BuckyApi>;
    appState?: AppState;
  } = {},
) {
  const { api } = await renderWithMockApi({
    appState: options.appState,
    api: options.api,
  });
  const user = userEvent.setup();

  await selectManifest(user);

  return { api, user };
}

export async function renderPresignStaleHarness(
  options: {
    api?: PresignGuardApiOverrides;
    appState?: AppState;
    switchedSnapshot?: RendererSnapshot;
  } = {},
) {
  let pushSnapshot: SnapshotCallback | undefined;
  const initialState = options.appState ?? makeState();
  const switchedSnapshot = options.switchedSnapshot ?? makeActiveTabSwitchSnapshot(initialState);
  const { api, user } = await renderSelectedManifest({
    appState: initialState,
    api: {
      ...options.api,
      onSnapshotChanged: vi.fn<SnapshotChanged>((callback) => {
        pushSnapshot = callback;
        return () => undefined;
      }),
    },
  });

  async function waitForSnapshotListener(): Promise<void> {
    await waitFor(() => expect(pushSnapshot).toBeDefined());
  }

  function pushSwitchedSnapshot(): void {
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
  }

  return {
    api,
    pushSwitchedSnapshot,
    user,
    waitForSnapshotListener,
  };
}

export async function openPresignDialog(user: UserEvent): Promise<HTMLElement> {
  await chooseInspectorAction(user, "Create presigned URL");
  return screen.findByRole("dialog", { name: presignDialogName });
}

export function expectPresignDialogClosed(): void {
  expect(screen.queryByRole("dialog", { name: presignDialogName })).toBeNull();
}

export async function expectStalePresignDialogClosed(): Promise<void> {
  expect(await screen.findByText(stalePresignSelectionMessage)).toBeInTheDocument();
  expectPresignDialogClosed();
}
