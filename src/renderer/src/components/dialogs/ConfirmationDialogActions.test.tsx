/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReactElement } from "react";
import type { BucketSummary } from "../../../../shared/types.js";
import { AlertDialog, AlertDialogContent } from "#components/ui/alert-dialog";
import { Dialog, DialogContent } from "#components/ui/dialog";
import type { DialogState, DialogStateUpdater } from "../../state/dialogStore.js";
import { makeConnection, makeTab } from "../app/appRenderPropsStateTestFixtures.js";
import { ConfirmDeleteBucketDialog } from "./ConfirmDeleteBucketDialog.js";
import { ConfirmDeleteDialog } from "./ConfirmDeleteDialog.js";
import { ConfirmRemoveConnectionDialog } from "./ConfirmRemoveConnectionDialog.js";
import { RegionMismatchDialog } from "./RegionMismatchDialog.js";

afterEach(() => {
  cleanup();
});

describe("confirmation dialog actions", () => {
  it("preserves bucket deletion guards, labels, icons, and callbacks", async () => {
    const user = userEvent.setup();
    const setDialog = vi.fn<(value: DialogStateUpdater) => void>();
    const confirmDeleteBucket = vi.fn<() => Promise<void>>(async () => undefined);
    const dialog = deleteBucketDialog();
    const { rerender } = renderConfirmation(
      <ConfirmDeleteBucketDialog
        confirmDeleteBucket={confirmDeleteBucket}
        dialog={dialog}
        setDialog={setDialog}
      />,
    );

    const cancelButton = screen.getByRole("button", { name: "Cancel delete bucket" });
    let deleteButton = screen.getByRole("button", { name: "Confirm delete bucket" });
    expectDialogMedia();
    expectButtonContract(cancelButton, "alert-dialog-cancel", "button");
    expectButtonContract(deleteButton, "alert-dialog-action", "submit");
    expect(deleteButton).toBeDisabled();

    rerender(
      <ConfirmationHarness>
        <ConfirmDeleteBucketDialog
          confirmDeleteBucket={confirmDeleteBucket}
          dialog={{ ...dialog, typed: dialog.bucket.name }}
          setDialog={setDialog}
        />
      </ConfirmationHarness>,
    );
    deleteButton = screen.getByRole("button", { name: "Confirm delete bucket" });
    expect(deleteButton).toBeEnabled();
    await user.click(deleteButton);
    expect(confirmDeleteBucket).toHaveBeenCalledOnce();

    const pinnedDialog = deleteBucketDialog({
      bucket: {
        manuallyPinned: true,
        name: "manual-archive",
        status: "unverified",
      },
      typed: "manual-archive",
    });
    rerender(
      <ConfirmationHarness>
        <ConfirmDeleteBucketDialog
          confirmDeleteBucket={confirmDeleteBucket}
          dialog={pinnedDialog}
          setDialog={setDialog}
        />
      </ConfirmationHarness>,
    );
    expect(screen.getByRole("button", { name: "Confirm remove pinned bucket" })).toHaveTextContent(
      "Remove Pin",
    );
    await user.click(screen.getByRole("button", { name: "Cancel delete bucket" }));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("submits typed object deletion through its form", async () => {
    const user = userEvent.setup();
    const confirmDelete = vi.fn<() => Promise<void>>(async () => undefined);
    const dialog = deleteObjectDialog();
    const { rerender } = renderConfirmation(
      <ConfirmDeleteDialog
        confirmDelete={confirmDelete}
        dialog={dialog}
        setDialog={vi.fn<(value: DialogStateUpdater) => void>()}
      />,
    );

    let deleteButton = screen.getByRole("button", { name: "Confirm delete" });
    expectDialogMedia();
    expectButtonContract(deleteButton, "alert-dialog-action", "submit");
    expect(deleteButton).toBeDisabled();
    await user.click(deleteButton);
    expect(confirmDelete).not.toHaveBeenCalled();

    rerender(
      <ConfirmationHarness>
        <ConfirmDeleteDialog
          confirmDelete={confirmDelete}
          dialog={{ ...dialog, typed: dialog.plan.typedValue! }}
          setDialog={vi.fn<(value: DialogStateUpdater) => void>()}
        />
      </ConfirmationHarness>,
    );
    deleteButton = screen.getByRole("button", { name: "Confirm delete" });
    expect(deleteButton).toBeEnabled();
    await user.click(screen.getByLabelText("Confirmation"));
    await user.keyboard("{Enter}");
    expect(confirmDelete).toHaveBeenCalledOnce();
  });

  it("preserves connection removal actions and callbacks", async () => {
    const user = userEvent.setup();
    const confirmRemoveConnection = vi.fn<() => Promise<void>>(async () => undefined);

    renderConfirmation(
      <ConfirmRemoveConnectionDialog
        confirmRemoveConnection={confirmRemoveConnection}
        dialog={{ connection: makeConnection(), kind: "confirm-remove-connection" }}
      />,
    );

    const cancelButton = screen.getByRole("button", { name: "Cancel remove connection" });
    const removeButton = screen.getByRole("button", { name: "Confirm remove connection" });
    expectDialogMedia();
    expectButtonContract(cancelButton, "alert-dialog-cancel", "button");
    expectButtonContract(removeButton, "alert-dialog-action", "submit");

    await user.click(removeButton);
    expect(confirmRemoveConnection).toHaveBeenCalledOnce();
    await user.click(cancelButton);
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it.each([
    {
      initialLabel: "Confirm delete",
      name: "object deletion",
      pendingLabel: "Deleting objects",
      spinnerAriaHidden: null,
      renderScenario: (confirm: () => Promise<void>) =>
        renderConfirmation(
          <ConfirmDeleteDialog
            confirmDelete={confirm}
            dialog={{ ...deleteObjectDialog(), typed: "logs/" }}
            setDialog={vi.fn<(value: DialogStateUpdater) => void>()}
          />,
        ),
    },
    {
      initialLabel: "Confirm delete bucket",
      name: "bucket deletion",
      pendingLabel: "Deleting bucket",
      spinnerAriaHidden: null,
      renderScenario: (confirm: () => Promise<void>) =>
        renderConfirmation(
          <ConfirmDeleteBucketDialog
            confirmDeleteBucket={confirm}
            dialog={deleteBucketDialog({ typed: "example-backups" })}
            setDialog={vi.fn<(value: DialogStateUpdater) => void>()}
          />,
        ),
    },
    {
      initialLabel: "Confirm remove connection",
      name: "connection removal",
      pendingLabel: "Removing AWS connection",
      spinnerAriaHidden: "true",
      renderScenario: (confirm: () => Promise<void>) =>
        renderConfirmation(
          <ConfirmRemoveConnectionDialog
            confirmRemoveConnection={confirm}
            dialog={{ connection: makeConnection(), kind: "confirm-remove-connection" }}
          />,
        ),
    },
  ])("guards pending $name from repeat submission", async (scenario) => {
    const pending = deferred<void>();
    const confirm = vi.fn<() => Promise<void>>(() => pending.promise);
    const user = userEvent.setup();
    scenario.renderScenario(confirm);

    await user.click(screen.getByRole("button", { name: scenario.initialLabel }));

    const pendingButton = screen.getByRole("button", { name: scenario.pendingLabel });
    expect(pendingButton).toBeDisabled();
    const spinner = pendingButton.querySelector('[data-slot="spinner"]');
    expect(spinner).toBeInTheDocument();
    expect(spinner?.getAttribute("aria-hidden")).toBe(scenario.spinnerAriaHidden);
    const form = pendingButton.closest("form");
    expect(form).toHaveAttribute("aria-busy", "true");
    fireEvent.submit(form as HTMLFormElement);
    expect(confirm).toHaveBeenCalledOnce();

    await act(async () => pending.resolve());
  });

  it.each([
    {
      fieldLabel: "Confirmation",
      name: "object deletion",
      renderScenario: (confirm: () => Promise<void>) =>
        renderConfirmation(
          <ConfirmDeleteDialog
            confirmDelete={confirm}
            dialog={{ ...deleteObjectDialog(), typed: "logs/" }}
            setDialog={vi.fn<(value: DialogStateUpdater) => void>()}
          />,
        ),
    },
    {
      fieldLabel: "Confirmation",
      name: "bucket deletion",
      renderScenario: (confirm: () => Promise<void>) =>
        renderConfirmation(
          <ConfirmDeleteBucketDialog
            confirmDeleteBucket={confirm}
            dialog={deleteBucketDialog({ typed: "example-backups" })}
            setDialog={vi.fn<(value: DialogStateUpdater) => void>()}
          />,
        ),
    },
  ])("marks the typed $name field disabled while pending", async (scenario) => {
    const pending = deferred<void>();
    const user = userEvent.setup();
    scenario.renderScenario(() => pending.promise);

    await user.click(screen.getByRole("button", { name: /^Confirm/u }));

    const typedField = screen.getByLabelText(scenario.fieldLabel);
    expect(typedField).toBeDisabled();
    expect(typedField.closest('[data-slot="field"]')).toHaveAttribute("data-disabled", "true");

    await act(async () => pending.resolve());
  });

  it("preserves the region adoption label, icon, and callback", async () => {
    const user = userEvent.setup();
    const confirmRegionAdoption = vi.fn<() => Promise<void>>(async () => undefined);

    render(
      <Dialog defaultOpen>
        <DialogContent>
          <RegionMismatchDialog
            bucket="example-backups"
            confirmRegionAdoption={confirmRegionAdoption}
            correctRegion="eu-west-1"
            currentRegion="us-east-1"
          />
        </DialogContent>
      </Dialog>,
    );

    const button = screen.getByRole("button", { name: "Use detected bucket region" });
    expect(button).toHaveAttribute("data-slot", "button");
    expect(button).toHaveAttribute("type", "button");
    expect(button).toHaveClass("bg-primary");
    expect(button.querySelector("svg")).toHaveAttribute("data-icon", "inline-start");
    expect(button).toHaveTextContent("Use eu-west-1");
    await user.click(button);
    expect(confirmRegionAdoption).toHaveBeenCalledOnce();
  });

  it("guards region adoption while the remote update is pending", async () => {
    const pending = deferred<void>();
    const confirmRegionAdoption = vi.fn<() => Promise<void>>(() => pending.promise);
    const user = userEvent.setup();

    render(
      <Dialog defaultOpen>
        <DialogContent>
          <RegionMismatchDialog
            bucket="example-backups"
            confirmRegionAdoption={confirmRegionAdoption}
            correctRegion="eu-west-1"
            currentRegion="us-east-1"
          />
        </DialogContent>
      </Dialog>,
    );

    await user.click(screen.getByRole("button", { name: "Use detected bucket region" }));
    const pendingButton = screen.getByRole("button", {
      name: "Applying detected bucket region",
    });
    expect(pendingButton).toBeDisabled();
    await user.click(pendingButton);
    expect(confirmRegionAdoption).toHaveBeenCalledOnce();

    await act(async () => pending.resolve());
  });
});

type DeleteBucketDialog = Extract<DialogState, { kind: "confirm-delete-bucket" }>;
type DeleteObjectDialog = Extract<DialogState, { kind: "confirm-delete" }>;

function deleteBucketDialog(patch: Partial<DeleteBucketDialog> = {}): DeleteBucketDialog {
  const connection = makeConnection();
  const tab = makeTab(connection.id);
  const bucket: BucketSummary = {
    manuallyPinned: false,
    name: "example-backups",
    status: "verified",
  };

  return {
    bucket,
    kind: "confirm-delete-bucket",
    source: {
      connectionId: connection.id,
      tabId: tab.id,
    },
    typed: "",
    ...patch,
  };
}

function deleteObjectDialog(): DeleteObjectDialog {
  const connection = makeConnection();
  const tab = makeTab(connection.id);

  return {
    keys: [],
    kind: "confirm-delete",
    plan: {
      examples: ["logs/"],
      level: "typed",
      message: "Delete logs recursively?",
      typedValue: "logs/",
    },
    prefixes: ["logs/"],
    source: {
      bucket: "example-backups",
      connectionId: connection.id,
      prefix: "",
      tabId: tab.id,
    },
    typed: "",
  };
}

function renderConfirmation(children: ReactElement): ReturnType<typeof render> {
  return render(<ConfirmationHarness>{children}</ConfirmationHarness>);
}

function ConfirmationHarness({ children }: { children: ReactElement }): ReactElement {
  return (
    <AlertDialog defaultOpen>
      <AlertDialogContent>{children}</AlertDialogContent>
    </AlertDialog>
  );
}

function expectButtonContract(
  button: HTMLElement,
  slot: "alert-dialog-action" | "alert-dialog-cancel",
  type: "button" | "submit",
): void {
  expect(button).toHaveAttribute("data-slot", slot);
  expect(button).toHaveAttribute("type", type);
  expect(button.querySelector("svg")).toHaveAttribute("data-icon", "inline-start");
}

function expectDialogMedia(): void {
  const dialog = screen.getByRole("alertdialog");
  const media = dialog.querySelector('[data-slot="alert-dialog-media"]');
  expect(media).toBeInTheDocument();
  expect(media?.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
}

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
