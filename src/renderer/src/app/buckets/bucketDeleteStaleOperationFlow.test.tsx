/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type { RendererSnapshot } from "../../../../shared/types.js";
import {
  connectionId,
  deferred,
  installAppTestHooks,
  makeActiveTabSwitchSnapshot,
  makeState,
  renderWithMockApi,
} from "../../test/appTestHarness.js";
import {
  confirmBucketDelete,
  openBucketDeleteDialog,
  typeBucketDeleteConfirmation,
} from "./bucketDeleteFlowTestHelpers.js";

type DeleteBucket = BuckyApi["deleteBucket"];
type OnSnapshotChanged = BuckyApi["onSnapshotChanged"];

describe("bucket delete stale operation flow", () => {
  installAppTestHooks();

  it("reconciles successful bucket deletes when the active tab changes during deletion", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const deleteBucket = deferred<void>();
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        deleteBucket: vi.fn<DeleteBucket>(() => deleteBucket.promise),
        onSnapshotChanged: vi.fn<OnSnapshotChanged>((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();

    const dialog = await openBucketDeleteDialog(user);
    await typeBucketDeleteConfirmation(user, dialog);
    await confirmBucketDelete(user, dialog);

    await waitFor(() =>
      expect(api.deleteBucket).toHaveBeenCalledWith(connectionId, "example-backups"),
    );
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      deleteBucket.resolve();
      await deleteBucket.promise;
    });

    expect(
      await screen.findByText("Deleted bucket example-backups. Choose a bucket."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("alertdialog", { name: "Delete Bucket" })).toBeNull();
    expect(api.updateTab).toHaveBeenCalledTimes(2);
    expect(
      screen.queryByText("Bucket context changed. Open the bucket menu again to continue."),
    ).toBeNull();
  });

  it("suppresses stale bucket delete failures after the active tab changes during deletion", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const deleteBucket = deferred<void>();
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        deleteBucket: vi.fn<DeleteBucket>(() => deleteBucket.promise),
        onSnapshotChanged: vi.fn<OnSnapshotChanged>((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");

    const dialog = await openBucketDeleteDialog(user);
    await typeBucketDeleteConfirmation(user, dialog);
    await confirmBucketDelete(user, dialog);

    await waitFor(() =>
      expect(api.deleteBucket).toHaveBeenCalledWith(connectionId, "example-backups"),
    );
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      deleteBucket.reject(new Error("Bucket is not empty."));
      await deleteBucket.promise.catch(() => undefined);
    });

    expect(
      await screen.findByText("Bucket context changed. Open the bucket menu again to continue."),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Delete bucket failed: Bucket is not empty."),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("alertdialog", { name: "Delete Bucket" })).toBeNull();
  });
});
