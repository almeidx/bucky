/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import { deleteConfirmationPlan } from "../../../../shared/modelPlans.js";
import type { BucketSummary, ConnectionMetadata, OperationReport, RendererSnapshot } from "../../../../shared/types.js";
import type { DialogState } from "../../state/dialogState.js";
import { getDialogState, setDialog } from "../../state/dialogStore.js";
import { connectionId, makeOperationReport, makeSnapshot, makeState } from "../../test/appTestFixtures.js";
import { activeConnectionDialogSource, activeDialogSource, renderDialog } from "./dialogTestHarness.js";

describe("confirmation dialog actions", () => {
	it("preserves bucket deletion guards, labels, icons, and the provider delete", async () => {
		const user = userEvent.setup();
		const dialog = deleteBucketDialog();
		const api = renderDialog(dialog);

		const cancelButton = screen.getByRole("button", { name: "Cancel delete bucket" });
		let deleteButton = screen.getByRole("button", { name: "Confirm delete bucket" });
		expectDialogMedia();
		expectButtonContract(cancelButton, "alert-dialog-cancel", "button");
		expectButtonContract(deleteButton, "alert-dialog-action", "submit");
		expect(deleteButton).toBeDisabled();

		act(() => setDialog({ ...dialog, typed: dialog.bucket.name }));
		deleteButton = screen.getByRole("button", { name: "Confirm delete bucket" });
		expect(deleteButton).toBeEnabled();
		await user.click(deleteButton);
		expect(api.deleteBucket).toHaveBeenCalledExactlyOnceWith(connectionId, dialog.bucket.name);
		await waitFor(() => expect(getDialogState()).toEqual({ kind: "none" }));

		act(() =>
			setDialog(
				deleteBucketDialog({
					bucket: {
						manuallyPinned: true,
						name: "manual-archive",
						status: "unverified",
					},
					typed: "manual-archive",
				}),
			),
		);
		expect(screen.getByRole("button", { name: "Confirm remove pinned bucket" })).toHaveTextContent("Remove Pin");
		await user.click(screen.getByRole("button", { name: "Cancel remove pinned bucket" }));
		expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
		expect(api.deleteBucket).toHaveBeenCalledOnce();
		expect(api.updateConnection).toHaveBeenCalledOnce();
	});

	it("submits typed object deletion through its form", async () => {
		const user = userEvent.setup();
		const dialog = deleteObjectDialog();
		const api = renderDialog(dialog);

		let deleteButton = screen.getByRole("button", { name: "Confirm delete" });
		expectDialogMedia();
		expectButtonContract(deleteButton, "alert-dialog-action", "submit");
		expect(deleteButton).toBeDisabled();
		await user.click(deleteButton);
		expect(api.startDelete).not.toHaveBeenCalled();

		act(() => setDialog({ ...dialog, typed: dialog.plan.typedValue! }));
		deleteButton = screen.getByRole("button", { name: "Confirm delete" });
		expect(deleteButton).toBeEnabled();
		await user.click(screen.getByLabelText("Confirmation"));
		await user.keyboard("{Enter}");
		expect(api.startDelete).toHaveBeenCalledExactlyOnceWith({
			connectionId,
			bucket: "example-backups",
			keys: [],
			prefixes: ["logs/"],
		});
		await waitFor(() => expect(getDialogState()).toEqual({ kind: "none" }));
	});

	it("preserves connection removal actions and removes the connection", async () => {
		const user = userEvent.setup();
		const dialog = removeConnectionDialog();
		const api = renderDialog(dialog);

		const removeButton = screen.getByRole("button", { name: "Confirm remove connection" });
		expectDialogMedia();
		expectButtonContract(
			screen.getByRole("button", { name: "Cancel remove connection" }),
			"alert-dialog-cancel",
			"button",
		);
		expectButtonContract(removeButton, "alert-dialog-action", "submit");

		await user.click(removeButton);
		expect(api.removeConnection).toHaveBeenCalledExactlyOnceWith(connectionId);
		await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());

		act(() => setDialog(dialog));
		await user.click(screen.getByRole("button", { name: "Cancel remove connection" }));
		expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
		expect(api.removeConnection).toHaveBeenCalledOnce();
	});

	it.each([
		{
			initialLabel: "Confirm delete",
			name: "object deletion",
			pendingLabel: "Queueing delete",
			pendingText: "Queueing…",
			scenario: pendingObjectDeletion,
		},
		{
			initialLabel: "Confirm delete bucket",
			name: "bucket deletion",
			pendingLabel: "Deleting bucket",
			pendingText: "Deleting Bucket",
			scenario: pendingBucketDeletion,
		},
		{
			initialLabel: "Confirm remove connection",
			name: "connection removal",
			pendingLabel: "Removing connection",
			pendingText: "Removing",
			scenario: pendingConnectionRemoval,
		},
	])("guards pending $name from repeat submission", async ({ initialLabel, pendingLabel, pendingText, scenario }) => {
		const user = userEvent.setup();
		const { request, settle } = scenario();

		await user.click(screen.getByRole("button", { name: initialLabel }));

		const pendingButton = screen.getByRole("button", { name: pendingLabel });
		expect(pendingButton).toBeDisabled();
		expect(pendingButton.querySelector('[data-slot="spinner"]')).toBeInTheDocument();
		expect(pendingButton).toHaveTextContent(pendingText);
		const form = pendingButton.closest("form");
		expect(form).toHaveAttribute("aria-busy", "true");
		fireEvent.submit(form as HTMLFormElement);
		expect(request).toHaveBeenCalledOnce();

		await settle();
	});

	it.each([
		{ name: "object deletion", scenario: pendingObjectDeletion },
		{ name: "bucket deletion", scenario: pendingBucketDeletion },
	])("marks the typed $name field disabled while pending", async ({ scenario }) => {
		const user = userEvent.setup();
		const { settle } = scenario();

		await user.click(screen.getByRole("button", { name: /^Confirm/u }));

		const typedField = screen.getByLabelText("Confirmation");
		expect(typedField).toBeDisabled();
		expect(typedField.closest('[data-slot="field"]')).toHaveAttribute("data-disabled", "true");

		await settle();
	});

	it("exposes region adoption choices and guards the pending update", async () => {
		const pending = Promise.withResolvers<RendererSnapshot>();
		const user = userEvent.setup();
		const snapshot = makeSnapshot(makeState());
		const api = renderDialog(
			{
				kind: "region-mismatch",
				connectionId,
				bucket: "example-backups",
				correctRegion: "eu-west-1",
				currentRegion: "us-east-1",
			},
			{ rememberBucketRegion: vi.fn<BuckyApi["rememberBucketRegion"]>(() => pending.promise) },
			snapshot,
		);

		const cancel = screen.getByRole("button", { name: "Cancel" });
		const action = screen.getByRole("button", { name: "Save and Retry" });
		expect(cancel).toBeEnabled();
		expect(action).toBeEnabled();
		await user.click(action);
		const pendingButton = screen.getByRole("button", {
			name: "Saving and Retrying",
		});
		expect(pendingButton).toBeDisabled();
		expect(cancel).toBeDisabled();
		expect(pendingButton.closest("[aria-busy]")).toHaveAttribute("aria-busy", "true");
		await user.click(pendingButton);
		expect(api.rememberBucketRegion).toHaveBeenCalledExactlyOnceWith(connectionId, "example-backups", "eu-west-1");

		await act(async () => pending.resolve(snapshot));
		await waitFor(() => expect(getDialogState()).toEqual({ kind: "none" }));
	});
});

type DeleteBucketDialog = Extract<DialogState, { kind: "confirm-delete-bucket" }>;
type DeleteObjectDialog = Extract<DialogState, { kind: "confirm-delete" }>;
type RemoveConnectionDialog = Extract<DialogState, { kind: "confirm-remove-connection" }>;

interface PendingScenario {
	request: unknown;
	settle: () => Promise<void>;
}

function pendingObjectDeletion(): PendingScenario {
	const pending = Promise.withResolvers<OperationReport>();
	const api = renderDialog(
		{ ...deleteObjectDialog(), typed: "logs/" },
		{ startDelete: vi.fn<BuckyApi["startDelete"]>(() => pending.promise) },
	);
	return {
		request: api.startDelete,
		settle: () => settleClosed(() => pending.resolve(makeOperationReport("op_delete", "delete"))),
	};
}

function pendingBucketDeletion(): PendingScenario {
	const pending = Promise.withResolvers<void>();
	const api = renderDialog(deleteBucketDialog({ typed: "example-backups" }), {
		deleteBucket: vi.fn<BuckyApi["deleteBucket"]>(() => pending.promise),
	});
	return { request: api.deleteBucket, settle: () => settleClosed(() => pending.resolve()) };
}

function pendingConnectionRemoval(): PendingScenario {
	const pending = Promise.withResolvers<RendererSnapshot>();
	const snapshot = makeSnapshot(makeState());
	const api = renderDialog(
		removeConnectionDialog(),
		{ removeConnection: vi.fn<BuckyApi["removeConnection"]>(() => pending.promise) },
		snapshot,
	);
	return { request: api.removeConnection, settle: () => settleClosed(() => pending.resolve(snapshot)) };
}

async function settleClosed(resolve: () => void): Promise<void> {
	await act(async () => resolve());
	await waitFor(() => expect(getDialogState()).toEqual({ kind: "none" }));
}

function removeConnectionDialog(): RemoveConnectionDialog {
	const connection: ConnectionMetadata = makeSnapshot(makeState()).config.connections[0]!;
	return { connection, kind: "confirm-remove-connection" };
}

function deleteBucketDialog(patch: Partial<DeleteBucketDialog> = {}): DeleteBucketDialog {
	const bucket: BucketSummary = {
		manuallyPinned: false,
		name: "example-backups",
		status: "verified",
	};

	return {
		bucket,
		kind: "confirm-delete-bucket",
		source: activeConnectionDialogSource,
		typed: "",
		...patch,
	};
}

function deleteObjectDialog(): DeleteObjectDialog {
	return {
		attemptId: 1,
		keys: [],
		kind: "confirm-delete",
		plan: deleteConfirmationPlan({
			bucket: "example-backups",
			keys: [],
			prefixes: ["logs/"],
		}),
		prefixes: ["logs/"],
		rows: [{ id: "prefix:logs/", key: "logs/", type: "prefix", displayName: "logs" }],
		source: activeDialogSource,
		typed: "",
		versioningStatus: "unversioned",
	};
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
