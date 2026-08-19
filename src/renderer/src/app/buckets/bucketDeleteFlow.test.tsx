/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import { chooseSidebarBucketAction } from "../../components/chrome/sidebarBucketActionsTestHelpers.js";
import {
  connectionId,
  deferred,
  installAppTestHooks,
  renderWithMockApi,
} from "../../test/appTestHarness.js";
import {
  chooseBucketDeleteMenuItem,
  confirmBucketDelete,
  openBucketContextMenu,
  openBucketDeleteDialog,
  typeBucketDeleteConfirmation,
} from "./bucketDeleteFlowTestHelpers.js";

describe("bucket delete flow", () => {
  installAppTestHooks();

  it("opens a bucket context menu and deletes an empty bucket after typed confirmation", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();

    const menu = await openBucketContextMenu();
    expect(within(menu).getByRole("menuitem", { name: "Open Bucket" })).toBeInTheDocument();
    await chooseBucketDeleteMenuItem(user, menu);

    const dialog = await screen.findByRole("alertdialog", { name: "Delete Bucket" });
    expect(within(dialog).getByText(/object version/u)).toBeInTheDocument();
    expect(within(dialog).getByText(/delete marker/u)).toBeInTheDocument();
    const confirm = within(dialog).getByRole("button", { name: "Confirm delete bucket" });
    expect(confirm).toBeDisabled();

    await typeBucketDeleteConfirmation(user, dialog);
    await confirmBucketDelete(user, dialog);

    await waitFor(() =>
      expect(api.deleteBucket).toHaveBeenCalledWith(connectionId, "example-backups"),
    );
    await waitFor(() =>
      expect(screen.queryByRole("alertdialog", { name: "Delete Bucket" })).not.toBeInTheDocument(),
    );
    expect(screen.queryByLabelText("Open bucket example-backups")).not.toBeInTheDocument();
    expect(
      screen.getAllByText("Deleted bucket example-backups. Choose a bucket.").length,
    ).toBeGreaterThan(0);
  });

  it("reports active bucket cleanup failures after bucket deletion", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.updateTab).mockRejectedValueOnce(new Error("State store unavailable."));

    const dialog = await openBucketDeleteDialog(user);
    await typeBucketDeleteConfirmation(user, dialog);
    await confirmBucketDelete(user, dialog);

    await waitFor(() =>
      expect(api.deleteBucket).toHaveBeenCalledWith(connectionId, "example-backups"),
    );
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenCalledWith(
        expect.objectContaining({
          bucket: undefined,
          prefix: "",
          loaded: false,
        }),
      ),
    );
    await waitFor(() =>
      expect(screen.queryByRole("alertdialog", { name: "Delete Bucket" })).not.toBeInTheDocument(),
    );
    expect(screen.queryByLabelText("Open bucket example-backups")).not.toBeInTheDocument();
    expect(
      screen.getAllByText(/local cleanup is incomplete.*State store unavailable/u).length,
    ).toBeGreaterThan(0);
  });

  it("deletes an inactive bucket without clearing the active tab", async () => {
    const listBuckets = vi.fn(async () => [
      { name: "example-backups", status: "verified" as const, manuallyPinned: false },
      { name: "logs", status: "verified" as const, manuallyPinned: false },
    ]);
    const { api } = await renderWithMockApi({ api: { listBuckets } });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();

    const dialog = await openBucketDeleteDialog(user, "logs");
    await typeBucketDeleteConfirmation(user, dialog, "logs");
    await confirmBucketDelete(user, dialog);

    await waitFor(() => expect(api.deleteBucket).toHaveBeenCalledWith(connectionId, "logs"));
    expect(api.updateTab).not.toHaveBeenCalled();
    expect(screen.queryByRole("alertdialog", { name: "Delete Bucket" })).toBeNull();
    expect(screen.queryByLabelText("Open bucket logs")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Open bucket example-backups")).toBeInTheDocument();
    expect(screen.getByText("manifest.json")).toBeInTheDocument();
    expect(screen.getByText("Deleted bucket logs.")).toBeInTheDocument();
  });

  it("prevents an older bucket refresh from restoring a deleted bucket", async () => {
    type BucketListResult = Awaited<ReturnType<BuckyApi["listBuckets"]>>;
    const refresh = deferred<BucketListResult>();
    const initialBuckets: BucketListResult = [
      { name: "example-backups", status: "verified", manuallyPinned: false },
    ];
    const listBuckets = vi
      .fn()
      .mockResolvedValueOnce(initialBuckets)
      .mockImplementationOnce(() => refresh.promise);
    await renderWithMockApi({ api: { listBuckets } });
    const user = userEvent.setup();
    await screen.findByLabelText("Open bucket example-backups");

    await chooseSidebarBucketAction(user, "Refresh buckets");
    await waitFor(() => expect(listBuckets).toHaveBeenCalledTimes(2));
    const dialog = await openBucketDeleteDialog(user);
    await typeBucketDeleteConfirmation(user, dialog);
    await confirmBucketDelete(user, dialog);
    await waitFor(() => expect(screen.queryByLabelText("Open bucket example-backups")).toBeNull());

    await act(async () => {
      refresh.resolve(initialBuckets);
      await refresh.promise;
    });

    expect(screen.queryByLabelText("Open bucket example-backups")).toBeNull();
  });
});
