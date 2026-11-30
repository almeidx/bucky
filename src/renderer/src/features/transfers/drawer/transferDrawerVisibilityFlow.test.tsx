/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import type { OperationId, RendererSnapshot, TransferId } from "../../../../../shared/types.js";
import {
	connectionId,
	emitNativeMenuCommand,
	installAppTestHooks,
	makeState,
	nextTick,
	renderWithMockApi,
} from "../../../test/appTestHarness.js";

type User = ReturnType<typeof userEvent.setup>;

interface ToggleStep {
	trigger: (user: User, api: BuckyApi) => Promise<void>;
	open: boolean;
	expectState: () => Promise<void>;
}

const clickToolbarToggle = async (user: User): Promise<void> => {
	await user.click(screen.getByRole("button", { name: toggleTransfersButtonName }));
};

const clickHeaderHide = async (user: User): Promise<void> => {
	await user.click(screen.getByRole("button", { name: "Hide activity panel" }));
};

const emitViewMenuToggle = async (_user: User, api: BuckyApi): Promise<void> => {
	await emitNativeMenuCommand(api, "toggle-transfers");
};

const expectVisibleState = async (): Promise<void> => {
	await expectTransferDrawerVisible();
	await expectTogglePressed(true);
};

const expectHiddenState = async (): Promise<void> => {
	await waitFor(expectTransferDrawerHidden);
	await expectTogglePressed(false);
};

const toggleCases: { source: string; steps: ToggleStep[] }[] = [
	{
		source: "the toolbar and drawer header",
		steps: [
			{ trigger: clickToolbarToggle, open: false, expectState: expectHiddenState },
			{ trigger: clickToolbarToggle, open: true, expectState: expectVisibleState },
			{ trigger: clickHeaderHide, open: false, expectState: expectHiddenState },
		],
	},
	{
		source: "the View menu",
		steps: [
			{ trigger: emitViewMenuToggle, open: false, expectState: expectHiddenState },
			{ trigger: emitViewMenuToggle, open: true, expectState: expectVisibleState },
		],
	},
];

describe("transfer drawer visibility flow", () => {
	installAppTestHooks();

	it.each(toggleCases)("toggles the transfer drawer from $source", async ({ steps }) => {
		const { api } = await renderWithMockApi({ transfers: [runningTransfer()] });
		const user = userEvent.setup();

		await expectVisibleState();

		for (const step of steps) {
			await step.trigger(user, api);

			await waitFor(() =>
				expect(api.setLayout).toHaveBeenLastCalledWith(expect.objectContaining({ transferDrawerOpen: step.open })),
			);
			await step.expectState();
		}
	});

	it("returns keyboard focus to the toolbar transfer toggle after hiding the drawer", async () => {
		await renderWithMockApi({ transfers: [runningTransfer()] });
		const user = userEvent.setup();

		await expectTransferDrawerVisible();
		const hideTransfers = screen.getByRole("button", { name: "Hide activity panel" });
		hideTransfers.focus();
		await user.keyboard("{Enter}");

		await waitFor(expectTransferDrawerHidden);
		expect(screen.getByRole("button", { name: toggleTransfersButtonName })).toHaveFocus();
	});

	it("restores focus after a pointer hide because focus was inside the closing panel", async () => {
		await renderWithMockApi({ transfers: [runningTransfer()] });
		const user = userEvent.setup();

		await expectTransferDrawerVisible();
		await user.click(screen.getByRole("button", { name: "Hide activity panel" }));

		await waitFor(expectTransferDrawerHidden);
		expect(screen.getByRole("button", { name: toggleTransfersButtonName })).toHaveFocus();
	});

	it("keeps focus outside the drawer across native close and open commands", async () => {
		const { api } = await renderWithMockApi({ transfers: [runningTransfer()] });
		const objectList = await screen.findByRole("grid", { name: "Object list" });
		objectList.focus();

		await emitNativeMenuCommand(api, "toggle-transfers");
		await waitFor(expectTransferDrawerHidden);
		expect(objectList).toHaveFocus();

		await emitNativeMenuCommand(api, "toggle-transfers");
		await expectTransferDrawerVisible();
		expect(objectList).toHaveFocus();
	});

	it("restores focus after a native close when focus was inside the drawer", async () => {
		const { api } = await renderWithMockApi({ transfers: [runningTransfer()] });
		const activeTab = await screen.findByRole("tab", { name: /Active/u });
		activeTab.focus();

		await emitNativeMenuCommand(api, "toggle-transfers");

		await waitFor(expectTransferDrawerHidden);
		expect(screen.getByRole("button", { name: toggleTransfersButtonName })).toHaveFocus();
	});

	it("restores the transfer drawer collapsed state", async () => {
		const { api } = await renderWithMockApi({
			appState: makeState({}, { transferDrawerOpen: false }),
			transfers: [runningTransfer()],
		});

		await expectTogglePressed(false);
		expectTransferDrawerHidden();
		expect(api.setLayout).not.toHaveBeenCalled();
	});

	it("opens the inline drawer without moving focus from its toolbar control", async () => {
		await renderWithMockApi({
			appState: makeState({}, { transferDrawerOpen: false }),
			transfers: [runningTransfer()],
		});
		const user = userEvent.setup();
		const showActivity = await screen.findByRole("button", { name: "Show activity" });
		showActivity.focus();

		await user.keyboard("{Enter}");

		await expectTransferDrawerVisible();
		expect(screen.getByRole("button", { name: "Hide activity" })).toHaveFocus();
	});

	it("surfaces transfer drawer toggle failures without unhandled rejection", async () => {
		const unhandled: unknown[] = [];
		const onUnhandled = (reason: unknown): void => {
			unhandled.push(reason);
		};
		const { api } = await renderWithMockApi({
			api: {
				setLayout: vi.fn(async () => {
					throw new Error("Layout store unavailable.");
				}),
			},
		});
		const user = userEvent.setup();
		process.on("unhandledRejection", onUnhandled);
		try {
			expect(await screen.findByRole("region", { name: transfersRegionName })).toBeVisible();
			await expectTogglePressed(true);

			await user.click(screen.getByRole("button", { name: toggleTransfersButtonName }));

			expect(api.setLayout).toHaveBeenCalledWith(expect.objectContaining({ transferDrawerOpen: false }));
			await waitFor(() =>
				expect(
					screen.getAllByText("Transfer drawer layout update failed: Layout store unavailable.").length,
				).toBeGreaterThan(0),
			);
			expect(await screen.findByRole("region", { name: transfersRegionName })).toBeVisible();
			await expectTogglePressed(true);
			await nextTick();
			expect(unhandled).toEqual([]);
		} finally {
			process.off("unhandledRejection", onUnhandled);
		}
	});
});

const visibleTransferKey = "manual.json";
const transfersRegionName = "Activity";
const toggleTransfersButtonName = /^(?:Hide|Show) activity$/u;

function runningTransfer(
	overrides: Partial<RendererSnapshot["transfers"][number]> = {},
): RendererSnapshot["transfers"][number] {
	return {
		id: "transfer_1" as TransferId,
		operationId: "op_1" as OperationId,
		kind: "download",
		status: "running",
		connectionId,
		bucket: "example-backups",
		key: visibleTransferKey,
		bytesDone: 12,
		bytesTotal: 120,
		attempts: 1,
		message: "Downloading",
		...overrides,
	};
}

async function expectTransferDrawerVisible(): Promise<void> {
	expect(await screen.findByRole("region", { name: transfersRegionName })).toBeVisible();
	expect(await screen.findByText(visibleTransferKey)).toBeInTheDocument();
}

async function expectTogglePressed(pressed: boolean): Promise<void> {
	expect(await screen.findByRole("button", { name: toggleTransfersButtonName })).toHaveAttribute(
		"aria-pressed",
		String(pressed),
	);
}

function expectTransferDrawerHidden(): void {
	expect(screen.queryByRole("region", { name: transfersRegionName })).not.toBeInTheDocument();
	expect(screen.queryByText(visibleTransferKey)).not.toBeInTheDocument();
}
