/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  connectionId,
  installAppTestHooks,
  nextTick,
  renderWithMockApi,
} from "../../test/appTestHarness.js";
import {
  confirmBucketDelete,
  openBucketDeleteDialog,
  typeBucketDeleteConfirmation,
} from "./bucketDeleteFlowTestHelpers.js";

describe("bucket delete dialog flow", () => {
  installAppTestHooks();

  it("submits and cancels the delete bucket dialog from keyboard paths", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();

    await user.click(
      within(await openBucketDeleteDialog(user)).getByRole("button", {
        name: "Cancel delete bucket",
      }),
    );

    await waitFor(() =>
      expect(screen.queryByRole("alertdialog", { name: "Delete Bucket" })).not.toBeInTheDocument(),
    );
    expect(api.deleteBucket).not.toHaveBeenCalled();

    const firstDialog = await openBucketDeleteDialog(user);
    const firstInput = within(firstDialog).getByLabelText("Confirmation");
    await user.type(firstInput, "example-backups");
    await user.keyboard("{Enter}");

    await waitFor(() =>
      expect(api.deleteBucket).toHaveBeenCalledWith(connectionId, "example-backups"),
    );
    await waitFor(() =>
      expect(screen.queryByRole("alertdialog", { name: "Delete Bucket" })).not.toBeInTheDocument(),
    );
    expect(api.deleteBucket).toHaveBeenCalledTimes(1);
  });

  it("keeps bucket deletion inert when Enter is pressed with partial confirmation text", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();

    const dialog = await openBucketDeleteDialog(user);
    const input = within(dialog).getByLabelText("Confirmation");
    await user.type(input, "example");
    await user.keyboard("{Enter}");

    await nextTick();

    expect(api.deleteBucket).not.toHaveBeenCalled();
    expect(screen.getByRole("alertdialog", { name: "Delete Bucket" })).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Confirm delete bucket" })).toBeDisabled();
  });

  it("keeps typed confirmation for a provider failure and succeeds on retry", async () => {
    const deleteBucket = vi
      .fn()
      .mockRejectedValueOnce(new Error("Bucket is not empty."))
      .mockResolvedValueOnce(undefined);
    const { api } = await renderWithMockApi({ api: { deleteBucket } });
    const user = userEvent.setup();

    const dialog = await openBucketDeleteDialog(user);
    await typeBucketDeleteConfirmation(user, dialog);
    await confirmBucketDelete(user, dialog);

    await waitFor(() =>
      expect(api.deleteBucket).toHaveBeenCalledWith(connectionId, "example-backups"),
    );
    expect(screen.getByRole("alertdialog", { name: "Delete Bucket" })).toBeInTheDocument();
    expect(await within(dialog).findByRole("alert", { name: "Action failed" })).toHaveTextContent(
      "Delete bucket failed: Bucket is not empty. Remove all objects, object versions, and delete markers, then retry.",
    );
    expect(within(dialog).getByLabelText("Confirmation")).toHaveValue("example-backups");
    await user.click(within(dialog).getByRole("button", { name: "Retry delete bucket" }));

    await waitFor(() => expect(api.deleteBucket).toHaveBeenCalledTimes(2));
    await waitFor(() =>
      expect(screen.queryByRole("alertdialog", { name: "Delete Bucket" })).toBeNull(),
    );
  });
});
