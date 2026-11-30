/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import { userEvent, type UserEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import type { BucketSummary, RendererSnapshot } from "../../../../../shared/types.js";
import {
	connectionId,
	installAppTestHooks,
	makeActiveTabSwitchSnapshot,
	makeState,
	nextTick,
	renderWithMockApi,
} from "../../../test/appTestHarness.js";
import { openBucketContextMenu } from "../context-menu/bucketContextMenuFlowTestHelpers.js";
import { chooseSidebarBucketAction } from "../sidebar/sidebarBucketActionsTestHelpers.js";

export { openBucketContextMenu };

async function chooseBucketDeleteMenuItem(user: UserEvent, menu: HTMLElement): Promise<void> {
	await user.click(within(menu).getByRole("menuitem", { name: "Delete Bucket" }));
}

async function openBucketDeleteDialog(user: UserEvent, bucketName = "example-backups"): Promise<HTMLElement> {
	await chooseBucketDeleteMenuItem(user, await openBucketContextMenu(bucketName));

	return screen.findByRole("alertdialog", { name: "Delete Bucket" });
}

async function typeBucketDeleteConfirmation(
	user: UserEvent,
	dialog: HTMLElement,
	bucketName = "example-backups",
): Promise<void> {
	await user.type(within(dialog).getByLabelText("Confirmation"), bucketName);
}

async function confirmBucketDelete(user: UserEvent, dialog: HTMLElement): Promise<void> {
	await user.click(within(dialog).getByRole("button", { name: "Confirm delete bucket" }));
}

const deleteDialogName = "Delete Bucket";
const staleBucketStatus = "Bucket context changed. Open the bucket menu again to continue.";

describe("bucket delete flow", () => {
	installAppTestHooks();

	it("opens a bucket context menu and deletes an empty bucket after typed confirmation", async () => {
		const { api } = await renderWithMockApi();
		const user = userEvent.setup();

		const menu = await openBucketContextMenu();
		expect(within(menu).getByRole("menuitem", { name: "Open Bucket" })).toBeInTheDocument();
		await chooseBucketDeleteMenuItem(user, menu);

		const dialog = await screen.findByRole("alertdialog", { name: deleteDialogName });
		expect(within(dialog).getByText(/object version/u)).toBeInTheDocument();
		expect(within(dialog).getByText(/delete marker/u)).toBeInTheDocument();
		const confirm = within(dialog).getByRole("button", { name: "Confirm delete bucket" });
		expect(confirm).toBeDisabled();

		await typeBucketDeleteConfirmation(user, dialog);
		await confirmBucketDelete(user, dialog);

		await waitFor(() => expect(api.deleteBucket).toHaveBeenCalledWith(connectionId, "example-backups"));
		await expectDeleteDialogClosed();
		expect(screen.queryByLabelText("Open bucket example-backups")).not.toBeInTheDocument();
		expect(screen.getAllByText("Deleted bucket example-backups. Choose a bucket.").length).toBeGreaterThan(0);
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

		await waitFor(() => expect(api.deleteBucket).toHaveBeenCalledWith(connectionId, "example-backups"));
		await waitFor(() =>
			expect(api.updateTab).toHaveBeenCalledWith(
				expect.objectContaining({
					bucket: undefined,
					prefix: "",
					loaded: false,
				}),
			),
		);
		await expectDeleteDialogClosed();
		expect(screen.queryByLabelText("Open bucket example-backups")).not.toBeInTheDocument();
		expect(screen.getAllByText(/local cleanup is incomplete.*State store unavailable/u).length).toBeGreaterThan(0);
	});

	it("deletes an inactive bucket without clearing the active tab", async () => {
		const listBuckets = vi.fn<BuckyApi["listBuckets"]>(async () => [bucketRow("example-backups"), bucketRow("logs")]);
		const { api } = await renderWithMockApi({ api: { listBuckets } });
		const user = userEvent.setup();
		await screen.findByText("manifest.json");
		vi.mocked(api.updateTab).mockClear();

		const dialog = await openBucketDeleteDialog(user, "logs");
		await typeBucketDeleteConfirmation(user, dialog, "logs");
		await confirmBucketDelete(user, dialog);

		await waitFor(() => expect(api.deleteBucket).toHaveBeenCalledWith(connectionId, "logs"));
		expect(api.updateTab).not.toHaveBeenCalled();
		expect(screen.queryByRole("alertdialog", { name: deleteDialogName })).toBeNull();
		expect(screen.queryByLabelText("Open bucket logs")).not.toBeInTheDocument();
		expect(screen.getByLabelText("Open bucket example-backups")).toBeInTheDocument();
		expect(screen.getByText("manifest.json")).toBeInTheDocument();
		expect(screen.getByText("Deleted bucket logs.")).toBeInTheDocument();
	});

	it("prevents an older bucket refresh from restoring a deleted bucket", async () => {
		const refresh = Promise.withResolvers<BucketSummary[]>();
		const initialBuckets = [bucketRow("example-backups")];
		const listBuckets = vi
			.fn<BuckyApi["listBuckets"]>()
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

	it("submits and cancels the delete bucket dialog from keyboard paths", async () => {
		const { api } = await renderWithMockApi();
		const user = userEvent.setup();

		await user.click(
			within(await openBucketDeleteDialog(user)).getByRole("button", {
				name: "Cancel delete bucket",
			}),
		);

		await expectDeleteDialogClosed();
		expect(api.deleteBucket).not.toHaveBeenCalled();

		const firstDialog = await openBucketDeleteDialog(user);
		const firstInput = within(firstDialog).getByLabelText("Confirmation");
		await user.type(firstInput, "example-backups");
		await user.keyboard("{Enter}");

		await waitFor(() => expect(api.deleteBucket).toHaveBeenCalledWith(connectionId, "example-backups"));
		await expectDeleteDialogClosed();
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
		expect(screen.getByRole("alertdialog", { name: deleteDialogName })).toBeInTheDocument();
		expect(within(dialog).getByRole("button", { name: "Confirm delete bucket" })).toBeDisabled();
	});

	it("keeps typed confirmation for a provider failure and succeeds on retry", async () => {
		const deleteBucket = vi
			.fn<BuckyApi["deleteBucket"]>()
			.mockRejectedValueOnce(new Error("Bucket is not empty."))
			.mockResolvedValueOnce(undefined);
		const { api } = await renderWithMockApi({ api: { deleteBucket } });
		const user = userEvent.setup();

		const dialog = await openBucketDeleteDialog(user);
		await typeBucketDeleteConfirmation(user, dialog);
		await confirmBucketDelete(user, dialog);

		await waitFor(() => expect(api.deleteBucket).toHaveBeenCalledWith(connectionId, "example-backups"));
		expect(screen.getByRole("alertdialog", { name: deleteDialogName })).toBeInTheDocument();
		expect(await within(dialog).findByRole("alert", { name: "Action failed" })).toHaveTextContent(
			"Delete bucket failed: Bucket is not empty. Remove all objects, object versions, and delete markers, then retry.",
		);
		expect(within(dialog).getByLabelText("Confirmation")).toHaveValue("example-backups");
		await user.click(within(dialog).getByRole("button", { name: "Retry delete bucket" }));

		await waitFor(() => expect(api.deleteBucket).toHaveBeenCalledTimes(2));
		await waitFor(() => expect(screen.queryByRole("alertdialog", { name: deleteDialogName })).toBeNull());
	});

	it("does not open bucket delete confirmations after active tab changes", async () => {
		const snapshotPush = captureSnapshotPush();
		const initialState = makeState();
		const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
		const { api } = await renderWithMockApi({
			appState: initialState,
			api: { onSnapshotChanged: snapshotPush.onSnapshotChanged },
		});
		const user = userEvent.setup();
		await screen.findByLabelText("Open bucket example-backups");

		const menu = await openBucketContextMenu();

		await snapshotPush.push(switchedSnapshot);
		await chooseBucketDeleteMenuItem(user, menu);

		expect(await screen.findByText(staleBucketStatus)).toBeInTheDocument();
		expect(screen.queryByRole("alertdialog", { name: deleteDialogName })).toBeNull();
		expect(api.deleteBucket).not.toHaveBeenCalled();
		expect(screen.queryByRole("menu", { name: /^Bucket actions for /u })).not.toBeInTheDocument();
	});

	it("closes stale bucket delete confirmations after active tab changes", async () => {
		const snapshotPush = captureSnapshotPush();
		const initialState = makeState();
		const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
		const { api } = await renderWithMockApi({
			appState: initialState,
			api: { onSnapshotChanged: snapshotPush.onSnapshotChanged },
		});
		const user = userEvent.setup();
		await screen.findByLabelText("Open bucket example-backups");

		const dialog = await openBucketDeleteDialog(user);
		await typeBucketDeleteConfirmation(user, dialog);
		await snapshotPush.push(switchedSnapshot);
		await confirmBucketDelete(user, dialog);

		expect(await screen.findByText(staleBucketStatus)).toBeInTheDocument();
		expect(screen.queryByRole("alertdialog", { name: deleteDialogName })).toBeNull();
		expect(api.deleteBucket).not.toHaveBeenCalled();
	});

	it("reconciles successful bucket deletes when the active tab changes during deletion", async () => {
		const snapshotPush = captureSnapshotPush();
		const deleteBucket = Promise.withResolvers<void>();
		const initialState = makeState();
		const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
		const { api } = await renderWithMockApi({
			appState: initialState,
			api: {
				deleteBucket: vi.fn<BuckyApi["deleteBucket"]>(() => deleteBucket.promise),
				onSnapshotChanged: snapshotPush.onSnapshotChanged,
			},
		});
		const user = userEvent.setup();
		await screen.findByText("manifest.json");
		vi.mocked(api.updateTab).mockClear();

		const dialog = await openBucketDeleteDialog(user);
		await typeBucketDeleteConfirmation(user, dialog);
		await confirmBucketDelete(user, dialog);

		await waitFor(() => expect(api.deleteBucket).toHaveBeenCalledWith(connectionId, "example-backups"));
		await snapshotPush.push(switchedSnapshot);
		await act(async () => {
			deleteBucket.resolve();
			await deleteBucket.promise;
		});

		expect(await screen.findByText("Deleted bucket example-backups. Choose a bucket.")).toBeInTheDocument();
		expect(screen.queryByRole("alertdialog", { name: deleteDialogName })).toBeNull();
		expect(api.updateTab).toHaveBeenCalledTimes(2);
		expect(screen.queryByText(staleBucketStatus)).toBeNull();
	});

	it("suppresses stale bucket delete failures after the active tab changes during deletion", async () => {
		const snapshotPush = captureSnapshotPush();
		const deleteBucket = Promise.withResolvers<void>();
		const initialState = makeState();
		const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
		const { api } = await renderWithMockApi({
			appState: initialState,
			api: {
				deleteBucket: vi.fn<BuckyApi["deleteBucket"]>(() => deleteBucket.promise),
				onSnapshotChanged: snapshotPush.onSnapshotChanged,
			},
		});
		const user = userEvent.setup();
		await screen.findByText("manifest.json");

		const dialog = await openBucketDeleteDialog(user);
		await typeBucketDeleteConfirmation(user, dialog);
		await confirmBucketDelete(user, dialog);

		await waitFor(() => expect(api.deleteBucket).toHaveBeenCalledWith(connectionId, "example-backups"));
		await snapshotPush.push(switchedSnapshot);
		await act(async () => {
			deleteBucket.reject(new Error("Bucket is not empty."));
			await deleteBucket.promise.catch(() => undefined);
		});

		expect(await screen.findByText(staleBucketStatus)).toBeInTheDocument();
		expect(screen.queryByText("Delete bucket failed: Bucket is not empty.")).not.toBeInTheDocument();
		expect(screen.queryByRole("alertdialog", { name: deleteDialogName })).toBeNull();
	});
});

function bucketRow(name: string): BucketSummary {
	return { name, status: "verified", manuallyPinned: false };
}

async function expectDeleteDialogClosed(): Promise<void> {
	await waitFor(() => expect(screen.queryByRole("alertdialog", { name: deleteDialogName })).not.toBeInTheDocument());
}

function captureSnapshotPush() {
	let callback: ((snapshot: RendererSnapshot) => void) | undefined;
	return {
		onSnapshotChanged: vi.fn<BuckyApi["onSnapshotChanged"]>((next) => {
			callback = next;
			return () => undefined;
		}),
		async push(snapshot: RendererSnapshot): Promise<void> {
			await waitFor(() => expect(callback).toBeDefined());
			act(() => {
				callback?.(snapshot);
			});
		},
	};
}
