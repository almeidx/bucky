/* oxlint-disable vitest/require-mock-type-parameters */
import { act, screen, waitFor, within } from "@testing-library/react";
import { userEvent, type UserEvent } from "@testing-library/user-event";
import { expect, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type { AppState, RendererSnapshot } from "../../../../shared/types.js";
import {
  chooseInspectorAction,
  connectionId,
  makeActiveTabSwitchSnapshot,
  renderWithMockApi,
  selectManifest,
} from "../../test/appTestHarness.js";

export const tagsDialogName = "Tags";
export const staleTagSelectionStatus =
  "Tag edit selection changed. Select the object again to edit tags.";

export type HeadObjectResult = Awaited<ReturnType<BuckyApi["headObject"]>>;
export type StartTagEditResult = Awaited<ReturnType<BuckyApi["startTagEdit"]>>;

type TestUser = ReturnType<typeof userEvent.setup>;

export async function renderTagSwitchHarness(options: {
  api?: Partial<BuckyApi>;
  appState: AppState;
}): Promise<{
  api: BuckyApi;
  switchActiveTab(): Promise<void>;
  user: TestUser;
}> {
  let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
  const switchedSnapshot = makeActiveTabSwitchSnapshot(options.appState);
  const { api } = await renderWithMockApi({
    appState: options.appState,
    api: {
      ...options.api,
      onSnapshotChanged: vi.fn((callback) => {
        pushSnapshot = callback;
        return () => undefined;
      }),
    },
  });

  return {
    api,
    async switchActiveTab() {
      await waitFor(() => expect(pushSnapshot).toBeDefined());
      act(() => {
        pushSnapshot?.(switchedSnapshot);
      });
    },
    user: userEvent.setup(),
  };
}

export async function openTagsDialog(user: UserEvent): Promise<HTMLElement> {
  await chooseInspectorAction(user, "Edit tags");
  return screen.findByRole("dialog", { name: tagsDialogName });
}

export async function editTags(
  user: UserEvent,
  dialog: HTMLElement,
  value = "env=stage",
): Promise<void> {
  await user.clear(within(dialog).getByRole("textbox", { name: "Tags" }));
  await user.type(within(dialog).getByRole("textbox", { name: "Tags" }), value);
}

export async function submitTags(user: UserEvent, dialog: HTMLElement): Promise<void> {
  await user.click(within(dialog).getByLabelText("Save Tags"));
}

export async function startPendingTagPreflight(options: {
  api: BuckyApi;
  detailsResult: { promise: Promise<HeadObjectResult> };
  user: UserEvent;
}): Promise<void> {
  await selectManifest(options.user);
  vi.mocked(options.api.headObject).mockClear();
  vi.mocked(options.api.startTagEdit).mockClear();
  vi.mocked(options.api.headObject).mockImplementationOnce(() => options.detailsResult.promise);

  await chooseInspectorAction(options.user, "Edit tags");
  await waitFor(() =>
    expect(options.api.headObject).toHaveBeenCalledWith(
      connectionId,
      "example-backups",
      "manifest.json",
      true,
    ),
  );
}

export async function expectStageTagEditStarted(api: BuckyApi): Promise<void> {
  await waitFor(() =>
    expect(api.startTagEdit).toHaveBeenCalledWith({
      connectionId,
      bucket: "example-backups",
      key: "manifest.json",
      tags: { env: "stage" },
    }),
  );
  expect(api.startTagEdit).toHaveBeenCalledOnce();
}

export async function expectStaleTagSelectionStatus(): Promise<void> {
  expect(await screen.findByText(staleTagSelectionStatus)).toBeInTheDocument();
}

export function expectTagsDialogClosed(): void {
  expect(screen.queryByRole("dialog", { name: tagsDialogName })).toBeNull();
}
