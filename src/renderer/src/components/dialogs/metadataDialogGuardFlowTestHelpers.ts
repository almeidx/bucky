/* oxlint-disable vitest/require-mock-type-parameters */
import { act, screen, waitFor, within } from "@testing-library/react";
import { userEvent, type UserEvent } from "@testing-library/user-event";
import { expect, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type { AppState, RendererSnapshot } from "../../../../shared/types.js";
import {
  connectionId,
  makeActiveTabSwitchSnapshot,
  renderWithMockApi,
  selectManifest,
} from "../../test/appTestHarness.js";

export const problemContentType = "application/problem+json";
export const staleMetadataSelectionStatus =
  "Metadata rewrite selection changed. Select the object again to rewrite metadata.";

export type HeadObjectResult = Awaited<ReturnType<BuckyApi["headObject"]>>;
export type StartMetadataRewriteResult = Awaited<ReturnType<BuckyApi["startMetadataRewrite"]>>;

type TestUser = ReturnType<typeof userEvent.setup>;

export async function renderMetadataSwitchHarness(options: {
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

export async function openMetadataRewriteDialog(user: UserEvent): Promise<HTMLElement> {
  await user.click(screen.getByLabelText("Rewrite metadata"));
  return screen.findByRole("dialog", { name: "Metadata Rewrite dialog" });
}

export async function editMetadataContentType(
  user: UserEvent,
  dialog?: HTMLElement,
  value = problemContentType,
): Promise<void> {
  const view = dialog ? within(dialog) : screen;
  await user.clear(view.getByLabelText("Content type"));
  await user.type(view.getByLabelText("Content type"), value);
}

export async function submitMetadataRewrite(user: UserEvent, dialog?: HTMLElement): Promise<void> {
  const view = dialog ? within(dialog) : screen;
  await user.click(view.getByLabelText("Confirm metadata rewrite"));
}

export async function startPendingMetadataPreflight(options: {
  api: BuckyApi;
  detailsResult: { promise: Promise<HeadObjectResult> };
  user: UserEvent;
}): Promise<void> {
  await selectManifest(options.user);
  vi.mocked(options.api.headObject).mockClear();
  vi.mocked(options.api.startMetadataRewrite).mockClear();
  vi.mocked(options.api.headObject).mockImplementationOnce(() => options.detailsResult.promise);

  await options.user.click(screen.getByLabelText("Rewrite metadata"));
  await waitFor(() =>
    expect(options.api.headObject).toHaveBeenCalledWith(
      connectionId,
      "example-backups",
      "manifest.json",
      false,
    ),
  );
}

export async function expectProblemMetadataRewriteStarted(api: BuckyApi): Promise<void> {
  await waitFor(() =>
    expect(api.startMetadataRewrite).toHaveBeenCalledWith({
      connectionId,
      bucket: "example-backups",
      key: "manifest.json",
      storageClass: "Standard",
      contentType: problemContentType,
      contentDisposition: undefined,
      contentEncoding: undefined,
      cacheControl: undefined,
      userMetadata: { owner: "ops" },
    }),
  );
  expect(api.startMetadataRewrite).toHaveBeenCalledOnce();
}

export async function expectStaleMetadataSelectionStatus(): Promise<void> {
  expect(await screen.findByText(staleMetadataSelectionStatus)).toBeInTheDocument();
}

export function expectMetadataDialogClosed(): void {
  expect(screen.queryByRole("dialog", { name: "Metadata Rewrite dialog" })).toBeNull();
}
