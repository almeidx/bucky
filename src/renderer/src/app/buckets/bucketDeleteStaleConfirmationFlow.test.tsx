/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type { RendererSnapshot } from "../../../../shared/types.js";
import {
  installAppTestHooks,
  makeActiveTabSwitchSnapshot,
  makeState,
  renderWithMockApi,
} from "../../test/appTestHarness.js";
import {
  chooseBucketDeleteMenuItem,
  confirmBucketDelete,
  openBucketContextMenu,
  openBucketDeleteDialog,
  typeBucketDeleteConfirmation,
} from "./bucketDeleteFlowTestHelpers.js";

type OnSnapshotChanged = BuckyApi["onSnapshotChanged"];

describe("bucket delete stale confirmation flow", () => {
  installAppTestHooks();

  it("does not open bucket delete confirmations after active tab changes", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        onSnapshotChanged: vi.fn<OnSnapshotChanged>((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();
    await screen.findByLabelText("Open bucket example-backups");

    const menu = await openBucketContextMenu();

    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await chooseBucketDeleteMenuItem(user, menu);

    expect(
      await screen.findByText("Bucket context changed. Open the bucket menu again to continue."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("alertdialog", { name: "Delete Bucket" })).toBeNull();
    expect(api.deleteBucket).not.toHaveBeenCalled();
    expect(screen.queryByRole("menu", { name: /^Bucket actions for /u })).not.toBeInTheDocument();
  });

  it("closes stale bucket delete confirmations after active tab changes", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        onSnapshotChanged: vi.fn<OnSnapshotChanged>((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();
    await screen.findByLabelText("Open bucket example-backups");

    const dialog = await openBucketDeleteDialog(user);
    await typeBucketDeleteConfirmation(user, dialog);
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await confirmBucketDelete(user, dialog);

    expect(
      await screen.findByText("Bucket context changed. Open the bucket menu again to continue."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("alertdialog", { name: "Delete Bucket" })).toBeNull();
    expect(api.deleteBucket).not.toHaveBeenCalled();
  });
});
