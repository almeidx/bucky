/* @vitest-environment jsdom */
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { BucketSummary } from "../../../../shared/types.js";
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
  it("preserves bucket deletion guards, labels, variants, icons, and callbacks", async () => {
    const user = userEvent.setup();
    const setDialog = vi.fn<(value: DialogStateUpdater) => void>();
    const confirmDeleteBucket = vi.fn<() => Promise<void>>(async () => undefined);
    const dialog = deleteBucketDialog();
    const { rerender } = render(
      <ConfirmDeleteBucketDialog
        confirmDeleteBucket={confirmDeleteBucket}
        dialog={dialog}
        setDialog={setDialog}
      />,
    );

    const cancelButton = screen.getByRole("button", { name: "Cancel delete bucket" });
    let deleteButton = screen.getByRole("button", { name: "Confirm delete bucket" });
    expectButtonContract(cancelButton, "outline");
    expectButtonContract(deleteButton, "destructive");
    expect(deleteButton).toBeDisabled();

    await user.click(cancelButton);
    expect(setDialog).toHaveBeenCalledWith({ kind: "none" });
    expect(confirmDeleteBucket).not.toHaveBeenCalled();

    rerender(
      <ConfirmDeleteBucketDialog
        confirmDeleteBucket={confirmDeleteBucket}
        dialog={{ ...dialog, typed: dialog.bucket.name }}
        setDialog={setDialog}
      />,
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
      <ConfirmDeleteBucketDialog
        confirmDeleteBucket={confirmDeleteBucket}
        dialog={pinnedDialog}
        setDialog={setDialog}
      />,
    );
    expect(screen.getByRole("button", { name: "Confirm remove pinned bucket" })).toHaveTextContent(
      "Remove Pin",
    );
  });

  it("preserves typed object deletion guards and the destructive callback", async () => {
    const user = userEvent.setup();
    const confirmDelete = vi.fn<() => Promise<void>>(async () => undefined);
    const dialog = deleteObjectDialog();
    const { rerender } = render(
      <ConfirmDeleteDialog
        confirmDelete={confirmDelete}
        dialog={dialog}
        setDialog={vi.fn<(value: DialogStateUpdater) => void>()}
      />,
    );

    let deleteButton = screen.getByRole("button", { name: "Confirm delete" });
    expectButtonContract(deleteButton, "destructive");
    expect(deleteButton).toBeDisabled();
    await user.click(deleteButton);
    expect(confirmDelete).not.toHaveBeenCalled();

    rerender(
      <ConfirmDeleteDialog
        confirmDelete={confirmDelete}
        dialog={{ ...dialog, typed: dialog.plan.typedValue! }}
        setDialog={vi.fn<(value: DialogStateUpdater) => void>()}
      />,
    );
    deleteButton = screen.getByRole("button", { name: "Confirm delete" });
    expect(deleteButton).toBeEnabled();
    await user.click(deleteButton);
    expect(confirmDelete).toHaveBeenCalledOnce();
  });

  it("preserves connection removal action variants and callbacks", async () => {
    const user = userEvent.setup();
    const setDialog = vi.fn<(value: DialogStateUpdater) => void>();
    const confirmRemoveConnection = vi.fn<() => Promise<void>>(async () => undefined);

    render(
      <ConfirmRemoveConnectionDialog
        confirmRemoveConnection={confirmRemoveConnection}
        dialog={{ connection: makeConnection(), kind: "confirm-remove-connection" }}
        setDialog={setDialog}
      />,
    );

    const cancelButton = screen.getByRole("button", { name: "Cancel remove connection" });
    const removeButton = screen.getByRole("button", { name: "Confirm remove connection" });
    expectButtonContract(cancelButton, "outline");
    expectButtonContract(removeButton, "destructive");

    await user.click(cancelButton);
    expect(setDialog).toHaveBeenCalledWith({ kind: "none" });
    await user.click(removeButton);
    expect(confirmRemoveConnection).toHaveBeenCalledOnce();
  });

  it("preserves the region adoption label, outline variant, icon, and callback", async () => {
    const user = userEvent.setup();
    const confirmRegionAdoption = vi.fn<() => Promise<void>>(async () => undefined);

    render(
      <RegionMismatchDialog
        bucket="example-backups"
        confirmRegionAdoption={confirmRegionAdoption}
        correctRegion="eu-west-1"
        currentRegion="us-east-1"
      />,
    );

    const button = screen.getByRole("button", { name: "Use detected bucket region" });
    expectButtonContract(button, "outline");
    expect(button).toHaveTextContent("Use eu-west-1");
    await user.click(button);
    expect(confirmRegionAdoption).toHaveBeenCalledOnce();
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

function expectButtonContract(button: HTMLElement, variant: "destructive" | "outline"): void {
  expect(button).toHaveAttribute("data-slot", "button");
  expect(button).toHaveAttribute("type", "button");
  expect(button).toHaveClass(variant === "destructive" ? "bg-destructive/10" : "border-border");
  expect(button.querySelector("svg")).toHaveAttribute("data-icon", "inline-start");
}
