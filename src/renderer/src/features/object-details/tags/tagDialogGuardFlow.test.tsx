/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, within, waitFor } from "@testing-library/react";
import { userEvent, type UserEvent } from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import type { NormalizedError, AppState, RendererSnapshot } from "../../../../../shared/types.js";
import {
	chooseInspectorAction,
	installAppTestHooks,
	makeManifestDetails,
	makeState,
	nextTick,
	renderWithMockApi,
	selectManifest,
	connectionId,
	makeActiveTabSwitchSnapshot,
} from "../../../test/appTestHarness.js";

const tagsDialogName = "Edit tags";
const staleTagSelectionStatus = "Tag edit selection changed. Select the object again to edit tags.";

type HeadObjectResult = Awaited<ReturnType<BuckyApi["headObject"]>>;
type StartTagEditResult = Awaited<ReturnType<BuckyApi["startTagEdit"]>>;

type TestUser = ReturnType<typeof userEvent.setup>;

async function renderTagSwitchHarness(options: { api?: Partial<BuckyApi>; appState: AppState }): Promise<{
	api: BuckyApi;
	switchActiveTab: () => Promise<void>;
	user: TestUser;
}> {
	let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
	const switchedSnapshot = makeActiveTabSwitchSnapshot(options.appState);
	const { api } = await renderWithMockApi({
		appState: options.appState,
		api: {
			...options.api,
			onSnapshotChanged: vi.fn((callback) => {
				pushSnapshot = callback;
				return () => undefined;
			}),
		},
	});

	return {
		api,
		async switchActiveTab() {
			await waitFor(() => expect(pushSnapshot).toBeDefined());
			act(() => {
				pushSnapshot?.(switchedSnapshot);
			});
		},
		user: userEvent.setup(),
	};
}

async function openTagsDialog(user: UserEvent): Promise<HTMLElement> {
	await chooseInspectorAction(user, "Edit tags");
	return screen.findByRole("dialog", { name: tagsDialogName });
}

async function editTags(user: UserEvent, dialog: HTMLElement, value = "env=stage"): Promise<void> {
	await user.clear(within(dialog).getByRole("textbox", { name: "Tags" }));
	await user.type(within(dialog).getByRole("textbox", { name: "Tags" }), value);
}

async function submitTags(user: UserEvent, dialog: HTMLElement): Promise<void> {
	await user.click(within(dialog).getByLabelText("Save Tags"));
}

async function startPendingTagPreflight(options: {
	api: BuckyApi;
	detailsResult: { promise: Promise<HeadObjectResult> };
	user: UserEvent;
}): Promise<void> {
	await selectManifest(options.user);
	vi.mocked(options.api.headObject).mockClear();
	vi.mocked(options.api.startTagEdit).mockClear();
	vi.mocked(options.api.headObject).mockImplementationOnce(() => options.detailsResult.promise);

	await chooseInspectorAction(options.user, "Edit tags");
	await waitFor(() =>
		expect(options.api.headObject).toHaveBeenCalledWith(connectionId, "example-backups", "manifest.json", true),
	);
}

async function expectStageTagEditStarted(api: BuckyApi): Promise<void> {
	await waitFor(() =>
		expect(api.startTagEdit).toHaveBeenCalledWith({
			connectionId,
			bucket: "example-backups",
			key: "manifest.json",
			tags: { env: "stage" },
		}),
	);
	expect(api.startTagEdit).toHaveBeenCalledOnce();
}

async function expectStaleTagSelectionStatus(): Promise<void> {
	expect(await screen.findByText(staleTagSelectionStatus)).toBeInTheDocument();
}

function expectTagsDialogClosed(): void {
	expect(screen.queryByRole("dialog", { name: tagsDialogName })).toBeNull();
}

const unhandled: unknown[] = [];

function collectUnhandled(reason: unknown): void {
	unhandled.push(reason);
}

describe("tag dialog guard flow", () => {
	installAppTestHooks();

	beforeEach(() => {
		unhandled.length = 0;
		process.on("unhandledRejection", collectUnhandled);
	});

	afterEach(() => {
		process.off("unhandledRejection", collectUnhandled);
	});

	it("keeps tag edits closed when the detail refresh fails", async () => {
		const detailsError: NormalizedError = {
			category: "access-denied",
			title: "Permission denied",
			message: "The provider denied head object.",
			hint: "Check that the credentials allow s3:GetObject for the object key.",
		};
		const { api } = await renderWithMockApi();
		const user = userEvent.setup();
		await selectManifest(user);
		vi.mocked(api.headObject).mockClear();
		vi.mocked(api.headObject).mockRejectedValueOnce(detailsError);

		await chooseInspectorAction(user, "Edit tags");

		expect(within(await screen.findByRole("alert")).getByText("The provider denied head object.")).toBeInTheDocument();
		expectTagsDialogClosed();
		expect(api.startTagEdit).not.toHaveBeenCalled();
	});

	it("does not open tag edits after active tab changes during detail preflight", async () => {
		const detailsResult = Promise.withResolvers<HeadObjectResult>();
		const { api, switchActiveTab, user } = await renderTagSwitchHarness({
			appState: makeState(),
		});

		await startPendingTagPreflight({ api, detailsResult, user });
		await switchActiveTab();
		await act(async () => {
			detailsResult.resolve(makeManifestDetails());
			await detailsResult.promise;
		});

		await expectStaleTagSelectionStatus();
		expectTagsDialogClosed();
		expect(api.startTagEdit).not.toHaveBeenCalled();
	});

	it("surfaces tag edit start failures without closing the dialog", async () => {
		const tagStart = Promise.withResolvers<StartTagEditResult>();
		const { api } = await renderWithMockApi({
			api: {
				startTagEdit: vi.fn(() => tagStart.promise),
			},
		});
		const user = userEvent.setup();
		await selectManifest(user);

		const dialog = await openTagsDialog(user);
		expect(await screen.findByText(/without rewriting it/u)).toBeInTheDocument();
		await editTags(user, dialog);
		await submitTags(user, dialog);

		await expectStageTagEditStarted(api);
		const tags = screen.getByRole("textbox", { name: "Tags" });
		expect(tags).toBeDisabled();
		expect(tags.closest('[data-slot="field"]')).toHaveAttribute("data-disabled", "true");
		expect(within(dialog).getByRole("button", { name: "Cancel" })).toBeDisabled();
		expect(tags).toHaveValue("env=stage");
		await act(async () => {
			tagStart.reject(new Error("Tag queue unavailable."));
			await tagStart.promise.catch(() => undefined);
		});
		expect(await within(dialog).findByRole("alert", { name: "Action failed" })).toHaveTextContent(
			"Tag edit start failed: Tag queue unavailable.",
		);
		expect(screen.getByRole("dialog", { name: tagsDialogName })).toBeInTheDocument();
		expect(tags).toBeEnabled();
		expect(tags.closest('[data-slot="field"]')).not.toHaveAttribute("data-disabled");
		expect(tags).toHaveValue("env=stage");
		expect(screen.getByLabelText("Save Tags")).toBeEnabled();
		await nextTick();
		expect(unhandled).toEqual([]);
	});

	it("does not start tag edits from stale dialogs after active tab changes", async () => {
		const { api, switchActiveTab, user } = await renderTagSwitchHarness({
			appState: makeState(),
		});
		await selectManifest(user);

		const dialog = await openTagsDialog(user);
		await editTags(user, dialog);

		await switchActiveTab();
		await submitTags(user, dialog);

		await expectStaleTagSelectionStatus();
		expectTagsDialogClosed();
		expect(api.startTagEdit).not.toHaveBeenCalled();
	});

	it("does not surface tag edit start failures after active tab changes during start", async () => {
		const tagStart = Promise.withResolvers<StartTagEditResult>();
		const { api, switchActiveTab, user } = await renderTagSwitchHarness({
			appState: makeState(),
			api: {
				startTagEdit: vi.fn(() => tagStart.promise),
			},
		});
		await selectManifest(user);

		const dialog = await openTagsDialog(user);
		await editTags(user, dialog);
		await submitTags(user, dialog);

		await expectStageTagEditStarted(api);
		await switchActiveTab();
		await act(async () => {
			tagStart.reject(new Error("Tag queue unavailable."));
			await tagStart.promise.catch(() => undefined);
		});

		await expectStaleTagSelectionStatus();
		expect(screen.queryByText("Tag edit start failed: Tag queue unavailable.")).toBeNull();
		expectTagsDialogClosed();
		await nextTick();
		expect(unhandled).toEqual([]);
	});
});
