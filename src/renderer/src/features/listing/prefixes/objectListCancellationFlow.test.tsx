/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import { userEvent, type UserEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import {
	installAppTestHooks,
	nextTick,
	renderWithMockApi,
	trackUnhandledRejections,
} from "../../../test/appTestHarness.js";
import {
	type ListPrefixResult,
	loadAllObjectRow,
	loadAllResult,
	loadAllRowsDialogName,
	type ListPrefixRequest,
} from "../load-all/objectListPrefixLoadAllFlowTestHelpers.js";
import { prefixResult, startupRow } from "./objectListPrefixListingFlowTestHelpers.js";
import {
	lateStartupPrefixResult,
	startCancelableStartupPrefix,
} from "./objectListPrefixStartupCancellationFlowTestHelpers.js";
import { expectRefreshButtonState } from "./objectListRefreshFlowTestHelpers.js";

type ListPrefix = BuckyApi["listPrefix"];

type CancelableLoadAllListPrefix = ReturnType<typeof createCancelableLoadAllListPrefix>;

function createCancelableLoadAllListPrefix(nextPage: { promise: Promise<ListPrefixResult> }) {
	return vi.fn<ListPrefix>(async (request: ListPrefixRequest) => {
		if (request.continuationToken) {
			return nextPage.promise;
		}
		return loadAllResult({
			rows: [loadAllObjectRow("a.bin", 1), loadAllObjectRow("b.bin", 2), loadAllObjectRow("c.bin", 3)],
			continuationToken: "page-2",
			isTruncated: true,
			loadedCount: 3,
			statusMessage: "Loaded first page.",
		});
	});
}

async function startCancelableLoadAll(
	listPrefix: CancelableLoadAllListPrefix,
): Promise<{ requestId: string | undefined; user: UserEvent }> {
	const user = userEvent.setup();
	await screen.findByText("a.bin");
	screen.getByRole("button", { name: "Load all rows" }).focus();
	await user.keyboard("{Enter}");
	const dialog = await screen.findByRole("dialog", { name: loadAllRowsDialogName });
	within(dialog).getByRole("button", { name: "Load all rows" }).focus();
	await user.keyboard("{Enter}");
	await vi.waitFor(() => expect(listPrefix).toHaveBeenCalledTimes(2));

	return {
		requestId: listPrefix.mock.calls[1]?.[0].requestId,
		user,
	};
}

function lateLoadAllPageResult(): ListPrefixResult {
	return loadAllResult({
		rows: [loadAllObjectRow("d.bin", 4)],
	});
}

installAppTestHooks();

const cancelIpcFailure = () =>
	vi.fn<BuckyApi["cancelListPrefixRequest"]>(async () => {
		throw new Error("Cancel IPC unavailable.");
	});

type CancelableRun = {
	api: BuckyApi;
	requestId: string | undefined;
	user: UserEvent;
	settleLate: (outcome: "resolve" | "reject") => Promise<void>;
};

async function startStartupCancellation(apiOverrides: Partial<BuckyApi> = {}): Promise<CancelableRun> {
	const { api, requestId, startupPage, user } = await startCancelableStartupPrefix(apiOverrides);
	return {
		api,
		requestId,
		user,
		settleLate: async (outcome) => {
			await act(async () => {
				if (outcome === "resolve") {
					startupPage.resolve(lateStartupPrefixResult());
					await startupPage.promise;
					return;
				}
				startupPage.reject(new Error("Provider aborted the request."));
				await startupPage.promise.catch(() => undefined);
			});
		},
	};
}

async function startLoadAllCancellation(apiOverrides: Partial<BuckyApi> = {}): Promise<CancelableRun> {
	const nextPage = Promise.withResolvers<ListPrefixResult>();
	const listPrefix = createCancelableLoadAllListPrefix(nextPage);
	const { api } = await renderWithMockApi({ api: { ...apiOverrides, listPrefix } });
	const { requestId, user } = await startCancelableLoadAll(listPrefix);
	return {
		api,
		requestId,
		user,
		settleLate: async (outcome) => {
			await act(async () => {
				if (outcome === "resolve") {
					nextPage.resolve(lateLoadAllPageResult());
					await nextPage.promise;
					return;
				}
				nextPage.reject(new Error("Provider aborted the load-all request."));
				await nextPage.promise.catch(() => undefined);
			});
		},
	};
}

async function activateStartupCancel(run: CancelableRun, cancelButton: HTMLElement): Promise<void> {
	await run.user.click(cancelButton);
}

async function activateLoadAllCancel(run: CancelableRun, cancelButton: HTMLElement): Promise<void> {
	expect(screen.getAllByRole("button", { name: "Cancel load all rows" })).toHaveLength(1);
	expect(
		within(screen.getByRole("toolbar", { name: "Object browser" })).getByRole("button", {
			name: "Cancel load all rows",
		}),
	).toBe(cancelButton);
	expect(cancelButton).toHaveFocus();
	expect(cancelButton).toHaveAttribute("aria-busy", "true");
	expect(cancelButton).toBeEnabled();
	await run.user.keyboard("{Enter}");
}

function expectNoAdditionalCancelState(_run: CancelableRun, _cancelButton: HTMLElement): void {}

async function expectLoadAllCanceling(run: CancelableRun, cancelButton: HTMLElement): Promise<void> {
	expect(cancelButton).toHaveAccessibleName("Canceling load all rows");
	expect(cancelButton).toHaveAttribute("aria-busy", "true");
	expect(cancelButton).toHaveAttribute("aria-disabled", "true");
	expect(cancelButton).toBeEnabled();
	expect(cancelButton).toHaveFocus();
	await run.user.keyboard("{Enter}");
	expect(run.api.cancelListPrefixRequest).toHaveBeenCalledTimes(1);
}

function expectNoSettledFocus(): void {}

function expectLoadAllSettledFocus(): void {
	expect(screen.getByRole("button", { name: "Load all rows" })).toHaveFocus();
}

const cancelEntryPoints = [
	{
		entryPoint: "startup prefix listing",
		cancelLabel: "Cancel prefix load",
		cancelingMessage: "Canceling prefix load.",
		canceledMessage: "Prefix load canceled.",
		cancelFailureMessage: "Cancel prefix load failed: Cancel IPC unavailable.",
		findStatus: (text: string) => screen.findAllByText(text),
		start: startStartupCancellation,
		activateCancel: activateStartupCancel,
		expectCancelingState: expectNoAdditionalCancelState,
		expectSettledFocus: expectNoSettledFocus,
		presentAfterSettle: [],
		absentLabelsAfterSettle: [],
		absentAfterResolve: ["late.txt"],
		absentAfterReject: ["Refresh to load.", "Provider aborted the request."],
	},
	{
		entryPoint: "load-all prefix listing",
		cancelLabel: "Cancel load all rows",
		cancelingMessage: "Canceling load all.",
		canceledMessage: "Load all canceled after 3 loaded.",
		cancelFailureMessage: "Cancel load all failed: Cancel IPC unavailable.",
		findStatus: (text: string) => screen.findByText(text),
		start: startLoadAllCancellation,
		activateCancel: activateLoadAllCancel,
		expectCancelingState: expectLoadAllCanceling,
		expectSettledFocus: expectLoadAllSettledFocus,
		presentAfterSettle: [],
		absentLabelsAfterSettle: [],
		absentAfterResolve: ["d.bin"],
		absentAfterReject: ["Provider aborted the load-all request."],
	},
] as const;

function expectRowsAfterSettle(
	presentTexts: readonly string[],
	absentTexts: readonly string[],
	absentLabels: readonly string[],
): void {
	for (const text of presentTexts) {
		expect(screen.getByText(text)).toBeInTheDocument();
	}
	for (const text of absentTexts) {
		expect(screen.queryByText(text)).not.toBeInTheDocument();
	}
	for (const label of absentLabels) {
		expect(screen.queryByLabelText(label)).not.toBeInTheDocument();
	}
}

describe.each(cancelEntryPoints)("object list $entryPoint cancellation", (scenario) => {
	it("cancels an in-progress request and drops the late page", async () => {
		const run = await scenario.start();
		const cancelButton = await screen.findByLabelText(scenario.cancelLabel);

		await scenario.activateCancel(run, cancelButton);

		expect(run.api.cancelListPrefixRequest).toHaveBeenCalledWith(run.requestId);
		await scenario.findStatus(scenario.cancelingMessage);
		await scenario.expectCancelingState(run, cancelButton);

		await run.settleLate("resolve");

		await scenario.findStatus(scenario.canceledMessage);
		expectRowsAfterSettle(scenario.presentAfterSettle, scenario.absentAfterResolve, scenario.absentLabelsAfterSettle);
		scenario.expectSettledFocus();
	});

	it("keeps cancellation visible when the canceled request rejects", async () => {
		const run = await scenario.start();

		await run.user.click(await screen.findByLabelText(scenario.cancelLabel));

		expect(run.api.cancelListPrefixRequest).toHaveBeenCalledWith(run.requestId);
		await scenario.findStatus(scenario.cancelingMessage);

		await run.settleLate("reject");

		await scenario.findStatus(scenario.canceledMessage);
		expectRowsAfterSettle(scenario.presentAfterSettle, scenario.absentAfterReject, scenario.absentLabelsAfterSettle);
	});

	it("surfaces cancellation delivery failures without unhandled rejection", async () => {
		const run = await scenario.start({ cancelListPrefixRequest: cancelIpcFailure() });
		const rejections = trackUnhandledRejections();
		try {
			await run.user.click(await screen.findByLabelText(scenario.cancelLabel));

			expect(run.api.cancelListPrefixRequest).toHaveBeenCalledWith(run.requestId);
			expect((await screen.findAllByText(scenario.cancelFailureMessage)).length).toBeGreaterThan(0);
			await nextTick();
			expect(rejections.unhandled).toEqual([]);

			await run.settleLate("resolve");

			await scenario.findStatus(scenario.canceledMessage);
			expectRowsAfterSettle(scenario.presentAfterSettle, scenario.absentAfterResolve, scenario.absentLabelsAfterSettle);
		} finally {
			rejections.stop();
		}
	});
});

describe("object list manual refresh cancellation", () => {
	async function startRefreshCancellation(): Promise<{
		api: BuckyApi;
		refreshResult: PromiseWithResolvers<ListPrefixResult>;
		refreshButton: HTMLElement;
		requestId: string | undefined;
		user: UserEvent;
	}> {
		const refreshResult = Promise.withResolvers<ListPrefixResult>();
		const listPrefix = vi
			.fn<BuckyApi["listPrefix"]>()
			.mockResolvedValueOnce(prefixResult([startupRow("initial.log", 1)]))
			.mockImplementationOnce(() => refreshResult.promise);
		const { api } = await renderWithMockApi({ api: { listPrefix } });
		const user = userEvent.setup();

		expect(await screen.findByText("initial.log")).toBeInTheDocument();

		await user.click(screen.getByRole("button", { name: "Refresh objects" }));

		await waitFor(() => expect(listPrefix).toHaveBeenCalledTimes(2));
		return {
			api,
			refreshResult,
			refreshButton: screen.getByRole("button", { name: "Cancel refresh" }),
			requestId: listPrefix.mock.calls[1]?.[0].requestId,
			user,
		};
	}

	it("cancels an in-progress prefix refresh without replacing visible rows", async () => {
		const { api, refreshButton, refreshResult, requestId, user } = await startRefreshCancellation();

		expectRefreshButtonState(refreshButton, { busy: true, disabled: false });
		await user.click(refreshButton);

		expect(api.cancelListPrefixRequest).toHaveBeenCalledWith(requestId);
		const cancelingStatus = await screen.findByText("Canceling refresh.");
		expect(cancelingStatus).toHaveAttribute("aria-live", "polite");
		expect(screen.getByText("initial.log")).toBeInTheDocument();
		expectRefreshButtonState(refreshButton, { busy: true, disabled: true });
		expect(refreshButton).toHaveAccessibleName("Canceling refresh");
		await user.click(refreshButton);
		expect(api.cancelListPrefixRequest).toHaveBeenCalledTimes(1);

		refreshResult.resolve(prefixResult([startupRow("late-refresh.log", 2)]));

		expect(await screen.findByText("Refresh canceled.")).toBeInTheDocument();
		expect(screen.getByText("initial.log")).toBeInTheDocument();
		expect(screen.queryByText("late-refresh.log")).not.toBeInTheDocument();
		expect(refreshButton).toHaveAccessibleName("Refresh objects");
		expect(refreshButton).toHaveAttribute("aria-disabled", "false");
		expect(refreshButton).toHaveFocus();
	});

	it("keeps prefix refresh cancellation visible when the canceled request rejects", async () => {
		const { api, refreshButton, refreshResult, requestId, user } = await startRefreshCancellation();

		await user.click(refreshButton);

		expect(api.cancelListPrefixRequest).toHaveBeenCalledWith(requestId);
		expect(await screen.findByText("Canceling refresh.")).toHaveAttribute("aria-live", "polite");

		await act(async () => {
			refreshResult.reject(new Error("Provider aborted the prefix request."));
			await refreshResult.promise.catch(() => undefined);
		});

		expect(await screen.findByText("Refresh canceled.")).toBeInTheDocument();
		expect(screen.getByText("initial.log")).toBeInTheDocument();
		expect(screen.queryByText("Provider aborted the prefix request.")).not.toBeInTheDocument();
	});
});
