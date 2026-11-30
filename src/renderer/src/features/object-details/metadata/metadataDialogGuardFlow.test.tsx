/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, within, waitFor } from "@testing-library/react";
import { userEvent, type UserEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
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

const problemContentType = "application/problem+json";
const staleMetadataSelectionStatus = "Metadata rewrite selection changed. Select the object again to rewrite metadata.";

type HeadObjectResult = Awaited<ReturnType<BuckyApi["headObject"]>>;
type StartMetadataRewriteResult = Awaited<ReturnType<BuckyApi["startMetadataRewrite"]>>;

type TestUser = ReturnType<typeof userEvent.setup>;

async function renderMetadataSwitchHarness(options: { api?: Partial<BuckyApi>; appState: AppState }): Promise<{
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

async function openMetadataRewriteDialog(user: UserEvent): Promise<HTMLElement> {
	await chooseInspectorAction(user, "Rewrite metadata");
	return screen.findByRole("dialog", { name: "Rewrite metadata" });
}

async function editMetadataContentType(
	user: UserEvent,
	dialog?: HTMLElement,
	value = problemContentType,
): Promise<void> {
	const view = dialog ? within(dialog) : screen;
	await user.clear(view.getByLabelText("Content type"));
	await user.type(view.getByLabelText("Content type"), value);
}

async function submitMetadataRewrite(user: UserEvent, dialog?: HTMLElement): Promise<void> {
	const view = dialog ? within(dialog) : screen;
	await user.click(view.getByRole("button", { name: "Rewrite metadata" }));
}

async function startPendingMetadataPreflight(options: {
	api: BuckyApi;
	detailsResult: { promise: Promise<HeadObjectResult> };
	user: UserEvent;
}): Promise<void> {
	await selectManifest(options.user);
	vi.mocked(options.api.headObject).mockClear();
	vi.mocked(options.api.startMetadataRewrite).mockClear();
	vi.mocked(options.api.headObject).mockImplementationOnce(() => options.detailsResult.promise);

	await chooseInspectorAction(options.user, "Rewrite metadata");
	await waitFor(() =>
		expect(options.api.headObject).toHaveBeenCalledWith(connectionId, "example-backups", "manifest.json", false),
	);
}

async function expectProblemMetadataRewriteStarted(api: BuckyApi): Promise<void> {
	await waitFor(() =>
		expect(api.startMetadataRewrite).toHaveBeenCalledWith({
			connectionId,
			bucket: "example-backups",
			key: "manifest.json",
			storageClass: "Standard",
			contentType: problemContentType,
			contentDisposition: undefined,
			contentEncoding: undefined,
			cacheControl: undefined,
			userMetadata: { owner: "ops" },
		}),
	);
	expect(api.startMetadataRewrite).toHaveBeenCalledOnce();
}

async function expectStaleMetadataSelectionStatus(): Promise<void> {
	expect(await screen.findByText(staleMetadataSelectionStatus)).toBeInTheDocument();
}

function expectMetadataDialogClosed(): void {
	expect(screen.queryByRole("dialog", { name: "Rewrite metadata" })).toBeNull();
}

describe("metadata dialog guard flow", () => {
	installAppTestHooks();

	it("keeps metadata rewrite closed when the detail refresh fails", async () => {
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

		await chooseInspectorAction(user, "Rewrite metadata");

		expect(within(await screen.findByRole("alert")).getByText("The provider denied head object.")).toBeInTheDocument();
		expect(screen.queryByRole("heading", { name: "Rewrite metadata" })).not.toBeInTheDocument();
		expectMetadataDialogClosed();
		expect(api.startMetadataRewrite).not.toHaveBeenCalled();
	});

	it("does not open metadata rewrites after active tab changes during detail preflight", async () => {
		const detailsResult = Promise.withResolvers<HeadObjectResult>();
		const { api, switchActiveTab, user } = await renderMetadataSwitchHarness({
			appState: makeState(),
		});

		await startPendingMetadataPreflight({ api, detailsResult, user });
		await switchActiveTab();
		await act(async () => {
			detailsResult.resolve(makeManifestDetails());
			await detailsResult.promise;
		});

		await expectStaleMetadataSelectionStatus();
		expectMetadataDialogClosed();
		expect(api.startMetadataRewrite).not.toHaveBeenCalled();
	});

	it("surfaces metadata rewrite start failures without closing the dialog", async () => {
		const unhandled: unknown[] = [];
		const onUnhandled = (reason: unknown): void => {
			unhandled.push(reason);
		};
		const metadataStart = Promise.withResolvers<StartMetadataRewriteResult>();
		const { api } = await renderWithMockApi({
			api: {
				startMetadataRewrite: vi.fn(() => metadataStart.promise),
			},
		});
		const user = userEvent.setup();
		process.on("unhandledRejection", onUnhandled);
		try {
			await selectManifest(user);

			await chooseInspectorAction(user, "Rewrite metadata");
			expect(await screen.findByText("Rewrites this object")).toBeInTheDocument();
			const dialog = screen.getByRole("dialog", { name: "Rewrite metadata" });
			await editMetadataContentType(user);
			await submitMetadataRewrite(user);

			await expectProblemMetadataRewriteStarted(api);
			const controls = within(dialog).getAllByRole("textbox");
			expect(controls).toHaveLength(5);
			for (const control of controls) {
				expect(control).toBeDisabled();
				expect(control.closest('[data-slot="field"]')).toHaveAttribute("data-disabled", "true");
			}
			expect(within(dialog).getByRole("button", { name: "Cancel" })).toBeDisabled();
			await act(async () => {
				metadataStart.reject(new Error("Metadata queue unavailable."));
				await metadataStart.promise.catch(() => undefined);
			});
			expect(await within(dialog).findByRole("alert", { name: "Action failed" })).toHaveTextContent(
				"Metadata rewrite start failed: Metadata queue unavailable.",
			);
			expect(screen.getByRole("heading", { name: "Rewrite metadata" })).toBeInTheDocument();
			expect(screen.getByLabelText("Content type")).toHaveValue("application/problem+json");
			expect(screen.getByRole("button", { name: "Rewrite metadata" })).toBeEnabled();
			for (const control of controls) {
				expect(control).toBeEnabled();
				expect(control.closest('[data-slot="field"]')).not.toHaveAttribute("data-disabled");
			}
			await nextTick();
			expect(unhandled).toEqual([]);
		} finally {
			process.off("unhandledRejection", onUnhandled);
		}
	});

	it("does not start metadata rewrites from stale dialogs after active tab changes", async () => {
		const { api, switchActiveTab, user } = await renderMetadataSwitchHarness({
			appState: makeState(),
		});
		await selectManifest(user);

		const dialog = await openMetadataRewriteDialog(user);
		await editMetadataContentType(user, dialog);

		await switchActiveTab();
		await submitMetadataRewrite(user, dialog);

		await expectStaleMetadataSelectionStatus();
		expectMetadataDialogClosed();
		expect(api.startMetadataRewrite).not.toHaveBeenCalled();
	});

	it("does not surface metadata rewrite start failures after active tab changes during start", async () => {
		const unhandled: unknown[] = [];
		const onUnhandled = (reason: unknown): void => {
			unhandled.push(reason);
		};
		const metadataStart = Promise.withResolvers<StartMetadataRewriteResult>();
		const { api, switchActiveTab, user } = await renderMetadataSwitchHarness({
			appState: makeState(),
			api: {
				startMetadataRewrite: vi.fn(() => metadataStart.promise),
			},
		});
		process.on("unhandledRejection", onUnhandled);
		try {
			await selectManifest(user);

			const dialog = await openMetadataRewriteDialog(user);
			await editMetadataContentType(user, dialog);
			await submitMetadataRewrite(user, dialog);

			await expectProblemMetadataRewriteStarted(api);
			expect(screen.getByLabelText("Rewriting metadata").closest("form")).toHaveAttribute("aria-busy", "true");
			await switchActiveTab();
			await act(async () => {
				metadataStart.reject(new Error("Metadata queue unavailable."));
				await metadataStart.promise.catch(() => undefined);
			});

			await expectStaleMetadataSelectionStatus();
			expect(screen.queryByText("Metadata rewrite start failed: Metadata queue unavailable.")).toBeNull();
			expectMetadataDialogClosed();
			await nextTick();
			expect(unhandled).toEqual([]);
		} finally {
			process.off("unhandledRejection", onUnhandled);
		}
	});
});
