/* @vitest-environment jsdom */
import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Dialog, DialogContent } from "#components/ui/dialog";
import { manualBucketDialog } from "../../app/buckets/manualBucketActionRunnerTestFixtures.js";
import { ManualBucketDialog } from "./ManualBucketDialog.js";
import { UploadDialog } from "./UploadDialog.js";

describe("async form submit feedback", () => {
  afterEach(cleanup);

  it("shows upload progress and prevents duplicate form submission", async () => {
    const pending = deferred<void>();
    const confirmUpload = vi.fn<() => Promise<void>>(() => pending.promise);
    const user = userEvent.setup();

    render(
      <Dialog defaultOpen>
        <DialogContent>
          <UploadDialog
            bucket="example-backups"
            conflictPolicy="overwrite"
            paths={["/tmp/manifest.json"]}
            prefix=""
            confirmUpload={confirmUpload}
            onConflictPolicyChange={() => undefined}
          />
        </DialogContent>
      </Dialog>,
    );

    await user.click(screen.getByRole("button", { name: "Start upload" }));

    const pendingButton = screen.getByRole("button", { name: "Starting upload" });
    expect(pendingButton).toBeDisabled();
    expect(pendingButton).toHaveTextContent("Starting");
    expect(screen.getByRole("status", { name: "Loading" })).toHaveAttribute("data-slot", "spinner");

    const form = pendingButton.closest("form");
    expect(form).toBeInstanceOf(HTMLFormElement);
    fireEvent.submit(form as HTMLFormElement);
    expect(confirmUpload).toHaveBeenCalledOnce();

    await act(async () => pending.resolve());
  });

  it("disables both manual-bucket submit choices while the selected action is pending", async () => {
    const pending = deferred<void>();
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
    expect(pendingButton).toBeDisabled();
    expect(pendingButton).toHaveTextContent("Saving");
    expect(screen.getByRole("button", { name: "Save and open manual bucket" })).toBeDisabled();
    expect(saveManualBucket).toHaveBeenCalledOnce();
    expect(saveManualBucket).toHaveBeenCalledWith(false);

    const form = pendingButton.closest("form");
    expect(form).toBeInstanceOf(HTMLFormElement);
    fireEvent.submit(form as HTMLFormElement);
    expect(saveManualBucket).toHaveBeenCalledOnce();

    await act(async () => pending.resolve());
  });
});

function deferred<T>(): { promise: Promise<T>; resolve(value?: T): void } {
  let resolvePromise!: (value: T | PromiseLike<T>) => void;
  const promise = new Promise<T>((resolve) => {
    resolvePromise = resolve;
  });
  return {
    promise,
    resolve: (value) => resolvePromise(value as T),
  };
}
