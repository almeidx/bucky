/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { act, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import type { ReactElement } from "react";
import { describe, expect, it } from "vitest";
import { deleteConfirmationPlan } from "../../../../shared/modelPlans.js";
import type { DialogState, RenameDialogState } from "../../state/dialogState.js";
import { setDialog } from "../../state/dialogStore.js";
import { BatchRenameTypedConfirmation } from "../object-actions/rename/BatchRenameDialog.js";
import { useRenameDialogForm } from "../object-actions/rename/RenameDialog.js";
import { renameDialog, renameDialogSource } from "../object-actions/rename/renameDialogStateTestFixtures.js";
import { SingleObjectRenameNameField } from "../object-actions/rename/SingleObjectRenameDialog.js";
import { renderDialog } from "./dialogTestHarness.js";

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
		render(<SingleObjectRenameNameProbe dialog={renameDialog({ singleObjectName: "report.txt" })} />);

		const name = screen.getByRole("textbox", { name: "New name" });
		const guidance = screen.getByText("Enter a different file name to make a change.");
		expect(guidance).toHaveAttribute("data-slot", "field-description");
		expect(guidance).toHaveAttribute("id", "single-object-rename-name-description");
		expect(name).toHaveAttribute("aria-describedby", guidance.id);
		expect(name).toHaveAttribute("aria-invalid", "false");
		expect(name.closest('[data-slot="field"]')).toHaveAttribute("data-invalid", "false");

		await user.clear(name);
		expectInvalidField(name, "Enter a file name.", "single-object-rename-name-error");
		expect(screen.queryByText("Enter a different file name to make a change.")).not.toBeInTheDocument();

		await user.type(name, "renamed.txt");
		expectValidField(name, "single-object-rename-name-error");
		expect(screen.queryByText("Enter a different file name to make a change.")).not.toBeInTheDocument();
	});

	it("associates exact-value errors with recursive object deletion", () => {
		renderDialog(deleteObjectDialog(""));
		const confirmation = screen.getByRole("textbox", { name: "Confirmation" });
		expect(confirmation).toBeRequired();
		expectValidField(confirmation, "typed-delete-confirmation-error", "typed-delete-confirmation-description");

		act(() => setDialog(deleteObjectDialog("wrong/")));
		expectInvalidField(
			confirmation,
			"Confirmation does not match.",
			"typed-delete-confirmation-error",
			"typed-delete-confirmation-description",
		);

		act(() => setDialog(deleteObjectDialog("docs/")));
		expectValidField(confirmation, "typed-delete-confirmation-error", "typed-delete-confirmation-description");
	});

	it("associates exact-value errors with bucket deletion", () => {
		renderDialog(deleteBucketDialog(""));
		const confirmation = screen.getByRole("textbox", {
			name: "Confirmation",
		});
		expect(confirmation).toBeRequired();
		expectValidField(
			confirmation,
			"typed-bucket-delete-confirmation-error",
			"typed-bucket-delete-confirmation-description",
		);

		act(() => setDialog(deleteBucketDialog("wrong-bucket")));
		expectInvalidField(
			confirmation,
			"Confirmation does not match.",
			"typed-bucket-delete-confirmation-error",
			"typed-bucket-delete-confirmation-description",
		);

		act(() => setDialog(deleteBucketDialog("source-bucket")));
		expectValidField(
			confirmation,
			"typed-bucket-delete-confirmation-error",
			"typed-bucket-delete-confirmation-description",
		);
	});
});

function BatchRenameConfirmationProbe({ dialog }: { dialog: RenameDialogState }): ReactElement {
	const form = useRenameDialogForm(dialog);
	return <BatchRenameTypedConfirmation dialog={dialog} form={form} />;
}

function SingleObjectRenameNameProbe({ dialog }: { dialog: RenameDialogState }): ReactElement {
	const form = useRenameDialogForm(dialog);
	return <SingleObjectRenameNameField disabled={false} dialog={dialog} form={form} />;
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

function expectInvalidField(control: HTMLElement, message: string, errorId: string, descriptionId?: string): void {
	const error = screen.getByText(message);
	expect(error).toHaveAttribute("data-slot", "field-error");
	expect(error).toHaveAttribute("id", errorId);
	expect(control).toHaveAttribute("aria-describedby", descriptionId ? `${descriptionId} ${errorId}` : errorId);
	expect(control).toHaveAttribute("aria-invalid", "true");
	expect(control.closest('[data-slot="field"]')).toHaveAttribute("data-invalid", "true");
}

function expectValidField(control: HTMLElement, errorId: string, descriptionId?: string): void {
	expect(control.getAttribute("aria-describedby")).toBe(descriptionId ?? null);
	expect(control).toHaveAttribute("aria-invalid", "false");
	expect(control.closest('[data-slot="field"]')).toHaveAttribute("data-invalid", "false");
	expect(document.getElementById(errorId)).not.toBeInTheDocument();
}
