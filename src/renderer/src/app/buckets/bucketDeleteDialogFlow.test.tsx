/* @vitest-environment jsdom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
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
      expect(
        screen.queryByRole("dialog", { name: "Delete Bucket dialog" }),
      ).not.toBeInTheDocument(),
    );
    expect(api.deleteBucket).not.toHaveBeenCalled();

    const firstDialog = await openBucketDeleteDialog(user);
    const firstInput = within(firstDialog).getByLabelText("Typed bucket delete confirmation");
    await user.type(firstInput, "example-backups");
    fireEvent.keyDown(firstInput, { key: "Enter" });

    await waitFor(() =>
      expect(api.deleteBucket).toHaveBeenCalledWith(connectionId, "example-backups"),
    );
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: "Delete Bucket dialog" }),
      ).not.toBeInTheDocument(),
    );
    expect(api.deleteBucket).toHaveBeenCalledTimes(1);
  });

  it("keeps bucket deletion inert when Enter is pressed with partial confirmation text", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();

    const dialog = await openBucketDeleteDialog(user);
    const input = within(dialog).getByLabelText("Typed bucket delete confirmation");
    await user.type(input, "example");
    fireEvent.keyDown(input, { key: "Enter" });

    await nextTick();

    expect(api.deleteBucket).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog", { name: "Delete Bucket dialog" })).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Confirm delete bucket" })).toBeDisabled();
  });

  it("keeps the delete bucket dialog open when the provider rejects deletion", async () => {
    const { api } = await renderWithMockApi({
      api: {
        deleteBucket: vi.fn(async () => {
          throw new Error("Bucket is not empty.");
        }),
      },
    });
    const user = userEvent.setup();

    const dialog = await openBucketDeleteDialog(user);
    await typeBucketDeleteConfirmation(user, dialog);
    await confirmBucketDelete(user, dialog);

    await waitFor(() =>
      expect(api.deleteBucket).toHaveBeenCalledWith(connectionId, "example-backups"),
    );
    expect(screen.getByRole("dialog", { name: "Delete Bucket dialog" })).toBeInTheDocument();
    expect(screen.getByText("Delete bucket failed: Bucket is not empty.")).toBeInTheDocument();
  });
});
