/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Dialog, DialogContent } from "#components/ui/dialog";
import { manualBucketDialog } from "../../app/buckets/manualBucketActionRunnerTestFixtures.js";
import { uploadDialog } from "../../state/dialogSourceDialogTestFixtures.js";
import type { DialogStateUpdater } from "../../state/dialogStore.js";
import { DialogFrame } from "./DialogFrame.js";
import { ManualBucketDialog } from "./ManualBucketDialog.js";
import { UploadDialog } from "./UploadDialog.js";

describe("async form submit feedback", () => {
  afterEach(cleanup);

  it("shows upload progress and prevents duplicate form submission", async () => {
    const pending = Promise.withResolvers<void>();
    const confirmUpload = vi.fn<() => Promise<void>>(() => pending.promise);
    const setDialog = vi.fn<(value: DialogStateUpdater) => void>();
    const user = userEvent.setup();

    render(
      <DialogFrame dialog={uploadDialog()} setDialog={setDialog}>
        <UploadDialog
          bucket="example-backups"
          conflictPolicy="overwrite"
          entries={[{ path: "/tmp/manifest.json", kind: "file" }]}
          prefix=""
          confirmUpload={confirmUpload}
          onConflictPolicyChange={() => undefined}
        />
      </DialogFrame>,
    );

    expect(screen.queryByRole("button", { name: "Close dialog" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Start upload" }));

    const pendingButton = screen.getByRole("button", { name: "Starting upload" });
    const dialog = screen.getByRole("dialog", { name: "Upload" });
    expect(pendingButton).toBeDisabled();
    expect(pendingButton).toHaveTextContent("Starting");
    await waitFor(() => expect(dialog).toHaveFocus());
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
    expect(screen.getByRole("status", { name: "Loading" })).toHaveAttribute("data-slot", "spinner");
    const conflictPolicy = screen.getByLabelText("Remote conflict policy");
    expect(conflictPolicy).toBeDisabled();
    expect(conflictPolicy.closest("[data-slot='field']")).toHaveAttribute("data-disabled", "true");
    await user.selectOptions(conflictPolicy, "skip");
    expect(conflictPolicy).toHaveValue("overwrite");

    const form = pendingButton.closest("form");
    expect(form).toBeInstanceOf(HTMLFormElement);
    expect(form).toHaveAttribute("aria-busy", "true");
    fireEvent.submit(form as HTMLFormElement);
    expect(confirmUpload).toHaveBeenCalledOnce();

    await user.keyboard("{Escape}");
    expect(setDialog).not.toHaveBeenCalled();

    const overlay = document.querySelector("[data-slot='dialog-overlay']");
    expect(overlay).toBeInstanceOf(HTMLElement);
    await user.click(overlay as HTMLElement);
    expect(setDialog).not.toHaveBeenCalled();

    await act(async () => pending.resolve());
    await waitFor(() => expect(form).toHaveAttribute("aria-busy", "false"));
    expect(conflictPolicy).toBeEnabled();
    expect(screen.getByRole("button", { name: "Start upload" })).toHaveFocus();

    await user.keyboard("{Escape}");
    expect(setDialog).toHaveBeenCalledWith({ kind: "none" });
  });

  it("disables both manual-bucket submit choices while the selected action is pending", async () => {
    const pending = Promise.withResolvers<void>();
    const saveManualBucket = vi.fn<(openAfterSave?: boolean) => Promise<void>>(
      () => pending.promise,
    );
    const user = userEvent.setup();

    render(
      <Dialog defaultOpen>
        <DialogContent>
          <ManualBucketDialog
            dialog={manualBucketDialog("logs")}
            saveManualBucket={saveManualBucket}
            setDialog={() => undefined}
          />
        </DialogContent>
      </Dialog>,
    );

    await user.click(screen.getByRole("button", { name: "Save manual bucket" }));

    const pendingButton = screen.getByRole("button", { name: "Saving manual bucket" });
    const bucketInput = screen.getByLabelText("Bucket name");
    expect(pendingButton).toBeDisabled();
    expect(pendingButton).toHaveTextContent("Saving");
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Save and open manual bucket" })).toBeDisabled();
    expect(bucketInput).toBeDisabled();
    expect(bucketInput.closest("[data-slot='field']")).toHaveAttribute("data-disabled", "true");
    await user.type(bucketInput, "-changed");
    expect(bucketInput).toHaveValue("logs");
    expect(saveManualBucket).toHaveBeenCalledOnce();
    expect(saveManualBucket).toHaveBeenCalledWith(false);

    const form = pendingButton.closest("form");
    expect(form).toBeInstanceOf(HTMLFormElement);
    expect(form).toHaveAttribute("aria-busy", "true");
    fireEvent.submit(form as HTMLFormElement);
    expect(saveManualBucket).toHaveBeenCalledOnce();

    await act(async () => pending.resolve());
    await waitFor(() => expect(form).toHaveAttribute("aria-busy", "false"));
    expect(bucketInput).toBeEnabled();
  });
});
