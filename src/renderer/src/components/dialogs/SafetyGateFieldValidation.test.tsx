/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import type { ReactElement } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { deleteConfirmationPlan } from "../../../../shared/modelPlans.js";
import { AlertDialog, AlertDialogContent } from "#components/ui/alert-dialog";
import type { DialogState, RenameDialogState } from "../../state/dialogStore.js";
import { BatchRenameTypedConfirmation } from "./BatchRenameTypedConfirmation.js";
import { ConfirmDeleteBucketDialog } from "./ConfirmDeleteBucketDialog.js";
import { ConfirmDeleteDialog } from "./ConfirmDeleteDialog.js";
import { renameDialog, renameDialogSource } from "./renameDialogStateTestFixtures.js";
import { SingleObjectRenameNameField } from "./SingleObjectRenameNameField.js";
import { useRenameDialogForm } from "./useRenameDialogForm.js";

afterEach(() => {
  cleanup();
});

describe("safety-gate field validation", () => {
  it("associates required and mismatch errors with batch rename confirmation", async () => {
    const user = userEvent.setup();
    render(
      <BatchRenameConfirmationProbe
        dialog={renameDialog({
          singleObjectName: undefined,
          typedTarget: "prefix",
          typedValue: "docs/",
        })}
      />,
    );

    const confirmation = screen.getByRole("textbox", { name: "Confirmation" });
    expectInvalidField(
      confirmation,
      'Type "docs/" to confirm.',
      "batch-rename-typed-confirmation-error",
      "batch-rename-typed-confirmation-description",
    );

    await user.type(confirmation, "wrong/");
    expectInvalidField(
      confirmation,
      'Confirmation must exactly match "docs/".',
      "batch-rename-typed-confirmation-error",
      "batch-rename-typed-confirmation-description",
    );

    await user.clear(confirmation);
    await user.type(confirmation, "docs/");
    expectValidField(
      confirmation,
      "batch-rename-typed-confirmation-error",
      "batch-rename-typed-confirmation-description",
    );
  });

  it("treats an unchanged single rename as guidance and only an empty name as invalid", async () => {
    const user = userEvent.setup();
    render(
      <SingleObjectRenameNameProbe dialog={renameDialog({ singleObjectName: "report.txt" })} />,
    );

    const name = screen.getByRole("textbox", { name: "New name" });
    const guidance = screen.getByText("Enter a different file name to make a change.");
    expect(guidance).toHaveAttribute("data-slot", "field-description");
    expect(guidance).toHaveAttribute("id", "single-object-rename-name-description");
    expect(name).toHaveAttribute("aria-describedby", guidance.id);
    expect(name).toHaveAttribute("aria-invalid", "false");
    expect(name.closest('[data-slot="field"]')).toHaveAttribute("data-invalid", "false");

    await user.clear(name);
    expectInvalidField(name, "Enter a file name.", "single-object-rename-name-error");
    expect(
      screen.queryByText("Enter a different file name to make a change."),
    ).not.toBeInTheDocument();

    await user.type(name, "renamed.txt");
    expectValidField(name, "single-object-rename-name-error");
    expect(
      screen.queryByText("Enter a different file name to make a change."),
    ).not.toBeInTheDocument();
  });

  it("associates exact-value errors with recursive object deletion", () => {
    const { rerender } = renderConfirmation(
      <ConfirmDeleteDialog
        confirmDelete={async () => undefined}
        dialog={deleteObjectDialog("")}
        setDialog={() => {}}
      />,
    );
    const confirmation = screen.getByRole("textbox", { name: "Confirmation" });
    expect(confirmation).toBeRequired();
    expectValidField(
      confirmation,
      "typed-delete-confirmation-error",
      "typed-delete-confirmation-description",
    );

    rerender(
      <ConfirmationHarness>
        <ConfirmDeleteDialog
          confirmDelete={async () => undefined}
          dialog={deleteObjectDialog("wrong/")}
          setDialog={() => {}}
        />
      </ConfirmationHarness>,
    );
    expectInvalidField(
      confirmation,
      "Confirmation does not match.",
      "typed-delete-confirmation-error",
      "typed-delete-confirmation-description",
    );

    rerender(
      <ConfirmationHarness>
        <ConfirmDeleteDialog
          confirmDelete={async () => undefined}
          dialog={deleteObjectDialog("docs/")}
          setDialog={() => {}}
        />
      </ConfirmationHarness>,
    );
    expectValidField(
      confirmation,
      "typed-delete-confirmation-error",
      "typed-delete-confirmation-description",
    );
  });

  it("associates exact-value errors with bucket deletion", () => {
    const { rerender } = renderConfirmation(
      <ConfirmDeleteBucketDialog
        confirmDeleteBucket={async () => undefined}
        dialog={deleteBucketDialog("")}
        setDialog={() => {}}
      />,
    );
    const confirmation = screen.getByRole("textbox", {
      name: "Confirmation",
    });
    expect(confirmation).toBeRequired();
    expectValidField(
      confirmation,
      "typed-bucket-delete-confirmation-error",
      "typed-bucket-delete-confirmation-description",
    );

    rerender(
      <ConfirmationHarness>
        <ConfirmDeleteBucketDialog
          confirmDeleteBucket={async () => undefined}
          dialog={deleteBucketDialog("wrong-bucket")}
          setDialog={() => {}}
        />
      </ConfirmationHarness>,
    );
    expectInvalidField(
      confirmation,
      "Confirmation does not match.",
      "typed-bucket-delete-confirmation-error",
      "typed-bucket-delete-confirmation-description",
    );

    rerender(
      <ConfirmationHarness>
        <ConfirmDeleteBucketDialog
          confirmDeleteBucket={async () => undefined}
          dialog={deleteBucketDialog("source-bucket")}
          setDialog={() => {}}
        />
      </ConfirmationHarness>,
    );
    expectValidField(
      confirmation,
      "typed-bucket-delete-confirmation-error",
      "typed-bucket-delete-confirmation-description",
    );
  });
});

function BatchRenameConfirmationProbe({ dialog }: { dialog: RenameDialogState }): ReactElement {
  const form = useRenameDialogForm({ confirmRename: async () => undefined, dialog });
  return <BatchRenameTypedConfirmation dialog={dialog} form={form} onFieldChange={() => {}} />;
}

function SingleObjectRenameNameProbe({ dialog }: { dialog: RenameDialogState }): ReactElement {
  const form = useRenameDialogForm({ confirmRename: async () => undefined, dialog });
  return (
    <SingleObjectRenameNameField
      disabled={false}
      dialog={dialog}
      form={form}
      onFieldChange={() => {}}
    />
  );
}

type ConfirmDeleteState = Extract<DialogState, { kind: "confirm-delete" }>;
type DeleteBucketState = Extract<DialogState, { kind: "confirm-delete-bucket" }>;

function deleteObjectDialog(typed: string): ConfirmDeleteState {
  return {
    attemptId: 1,
    keys: [],
    kind: "confirm-delete",
    plan: deleteConfirmationPlan({ bucket: "source-bucket", keys: [], prefixes: ["docs/"] }),
    prefixes: ["docs/"],
    rows: [{ id: "prefix:docs/", key: "docs/", type: "prefix", displayName: "docs" }],
    source: renameDialogSource,
    typed,
    versioningStatus: "unversioned",
  };
}

function deleteBucketDialog(typed: string): DeleteBucketState {
  return {
    bucket: { manuallyPinned: false, name: "source-bucket", status: "verified" },
    kind: "confirm-delete-bucket",
    source: {
      connectionId: renameDialogSource.connectionId,
      tabId: renameDialogSource.tabId,
    },
    typed,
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

function expectInvalidField(
  control: HTMLElement,
  message: string,
  errorId: string,
  descriptionId?: string,
): void {
  const error = screen.getByText(message);
  expect(error).toHaveAttribute("data-slot", "field-error");
  expect(error).toHaveAttribute("id", errorId);
  expect(control).toHaveAttribute(
    "aria-describedby",
    descriptionId ? `${descriptionId} ${errorId}` : errorId,
  );
  expect(control).toHaveAttribute("aria-invalid", "true");
  expect(control.closest('[data-slot="field"]')).toHaveAttribute("data-invalid", "true");
}

function expectValidField(control: HTMLElement, errorId: string, descriptionId?: string): void {
  expect(control.getAttribute("aria-describedby")).toBe(descriptionId ?? null);
  expect(control).toHaveAttribute("aria-invalid", "false");
  expect(control.closest('[data-slot="field"]')).toHaveAttribute("data-invalid", "false");
  expect(document.getElementById(errorId)).not.toBeInTheDocument();
}
