/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { userEvent, type UserEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import {
	installAppTestHooks,
	makeActiveTabSwitchSnapshot,
	makeSnapshot,
	makeScrollableNearEnd,
	makeState,
	nextTick,
	renderWithMockApi,
	trackUnhandledRejections,
} from "../../../test/appTestHarness.js";
import {
	confirmLoadAllRows,
	loadAllObjectRow,
	loadAllResult,
	openLoadAllRowsDialog,
	type ListPrefixResult,
} from "../load-all/objectListPrefixLoadAllFlowTestHelpers.js";

type DirectJump = BuckyApi["directJump"];
type SetRowSoftCeiling = BuckyApi["setRowSoftCeiling"];

type User = ReturnType<typeof userEvent.setup>;

function directJumpToLargePartialPrefix() {
	return vi.fn<DirectJump>(async () => ({
		bucket: "example-backups",
		prefix: "logs/",
		treatedAs: "prefix",
		rows: {
			bucket: "example-backups",
			prefix: "logs/",
			rows: [
				{
					id: "object:logs/a.log",
					type: "object",
					key: "logs/a.log",
					displayName: "a.log",
					size: 1,
				},
				{
					id: "object:logs/b.log",
					type: "object",
					key: "logs/b.log",
					displayName: "b.log",
					size: 2,
				},
			],
			continuationToken: "page-2",
			isTruncated: true,
			loadedCount: 2,
			statusMessage: "Loaded first page.",
		},
	}));
}

async function openLargePartialPrefix(user: User): Promise<void> {
	await screen.findByText("manifest.json");
	await user.type(screen.getByLabelText("Path or S3 URI"), "logs/{Enter}");
	await screen.findByText("Load more rows?");
}

async function enterRowSoftCeiling(user: User, value: string): Promise<void> {
	const ceilingInput = screen.getByLabelText("Maximum rows to load");
	await user.clear(ceilingInput);
	await user.type(ceilingInput, value);
}

installAppTestHooks();

type GuardRun = {
	api: BuckyApi;
	listPrefix: ReturnType<typeof vi.fn<BuckyApi["listPrefix"]>>;
	user: UserEvent;
};

function twoRowPartialPage(): ListPrefixResult {
	return loadAllResult({
		rows: [loadAllObjectRow("a.log", 1), loadAllObjectRow("b.log", 2)],
		continuationToken: "page-2",
		isTruncated: true,
		statusMessage: "Loaded first page.",
	});
}

async function startLoadAllAtCeiling(): Promise<GuardRun> {
	const listPrefix = vi.fn<BuckyApi["listPrefix"]>(async (request) => {
		if (request.continuationToken) {
			return loadAllResult({
				rows: [loadAllObjectRow("d.bin", 4), loadAllObjectRow("e.bin", 5)],
				continuationToken: "page-3",
				isTruncated: true,
				loadedCount: 5,
				statusMessage: "Loaded second page.",
			});
		}
		return loadAllResult({
			rows: [loadAllObjectRow("a.bin", 1), loadAllObjectRow("b.bin", 2), loadAllObjectRow("c.bin", 3)],
			continuationToken: "page-2",
			isTruncated: true,
			statusMessage: "Loaded first page.",
		});
	});
	const { api } = await renderWithMockApi({
		config: { rowSoftCeiling: 4 },
		api: { listPrefix },
	});
	const user = userEvent.setup();

	await screen.findByText("a.bin");
	await confirmLoadAllRows(user, await openLoadAllRowsDialog(user));
	await screen.findByText("Load more rows?");
	return { api, listPrefix, user };
}

const softCeilingEntryPoints = [
	{
		entryPoint: "direct jump",
		listPrefixCalls: 1,
		presentTexts: ["2 rows are loaded. Loading more uses additional memory.", "a.log", "b.log"],
		absentTexts: [],
		start: async (): Promise<GuardRun> => {
			const { api } = await renderWithMockApi({
				config: { rowSoftCeiling: 2 },
				api: { directJump: directJumpToLargePartialPrefix() },
			});
			const user = userEvent.setup();
			await openLargePartialPrefix(user);
			return { api, listPrefix: vi.mocked(api.listPrefix), user };
		},
	},
	{
		entryPoint: "manual refresh",
		listPrefixCalls: 2,
		presentTexts: ["a.log", "b.log"],
		absentTexts: ["initial.log"],
		start: async (): Promise<GuardRun> => {
			const listPrefix = vi
				.fn<BuckyApi["listPrefix"]>()
				.mockResolvedValueOnce(loadAllResult({ rows: [loadAllObjectRow("initial.log", 1)], loadedCount: 1 }))
				.mockResolvedValueOnce(twoRowPartialPage());
			const { api } = await renderWithMockApi({
				config: { rowSoftCeiling: 2 },
				api: { listPrefix },
			});
			const user = userEvent.setup();

			await screen.findByText("initial.log");
			await user.click(screen.getByRole("button", { name: "Refresh objects" }));
			await screen.findByText("Load more rows?");
			return { api, listPrefix, user };
		},
	},
	{
		entryPoint: "next-page prefetch",
		listPrefixCalls: 2,
		presentTexts: ["second-page.log", "2 rows are loaded. Loading more uses additional memory."],
		absentTexts: [],
		start: async (): Promise<GuardRun> => {
			const nextPage = Promise.withResolvers<ListPrefixResult>();
			const listPrefix = vi.fn<BuckyApi["listPrefix"]>(async (request) => {
				if (request.continuationToken) {
					return nextPage.promise;
				}
				return loadAllResult({
					rows: [loadAllObjectRow("first-page.log", 1)],
					continuationToken: "page-2",
					isTruncated: true,
					statusMessage: "Loaded first page.",
				});
			});
			const { api } = await renderWithMockApi({
				config: { rowSoftCeiling: 2 },
				api: { listPrefix },
			});
			const user = userEvent.setup();

			await screen.findByText("first-page.log");
			fireEvent.scroll(makeScrollableNearEnd(screen.getByLabelText("Object list")));
			await vi.waitUntil(() => listPrefix.mock.calls.length >= 2);

			await act(async () => {
				nextPage.resolve(
					loadAllResult({
						rows: [loadAllObjectRow("second-page.log", 2)],
						continuationToken: "page-3",
						isTruncated: true,
						loadedCount: 2,
						statusMessage: "Loaded second page.",
					}),
				);
				await nextPage.promise;
			});
			await screen.findByText("Load more rows?");
			return { api, listPrefix, user };
		},
	},
] as const;

describe("object list row soft-ceiling guard", () => {
	it.each(softCeilingEntryPoints)(
		"shows the row soft-ceiling guard when $entryPoint reaches the ceiling",
		async ({ absentTexts, listPrefixCalls, presentTexts, start }) => {
			const { api, listPrefix } = await start();

			const dialog = screen.getByRole("dialog", { name: "Load more rows?" });
			expect(dialog).toBeInTheDocument();
			expect(dialog).toHaveAccessibleDescription("2 rows are loaded. Loading more uses additional memory.");
			for (const text of presentTexts) {
				expect(screen.getByText(text)).toBeInTheDocument();
			}
			for (const text of absentTexts) {
				expect(screen.queryByText(text)).not.toBeInTheDocument();
			}
			expect(listPrefix).toHaveBeenCalledTimes(listPrefixCalls);
			expect(api.setRowSoftCeiling).not.toHaveBeenCalled();
		},
	);

	it("stops load-all at the row soft ceiling until the user raises it", async () => {
		const { api, listPrefix, user } = await startLoadAllAtCeiling();

		expect(screen.getByText("Load more rows?")).toBeInTheDocument();
		expect(listPrefix).toHaveBeenCalledTimes(2);
		expect(listPrefix).toHaveBeenLastCalledWith(expect.objectContaining({ continuationToken: "page-2" }));

		await enterRowSoftCeiling(user, "6000");
		await user.click(screen.getByRole("button", { name: "Increase limit" }));

		expect(api.setRowSoftCeiling).toHaveBeenCalledWith(6000);
	});

	it("blocks automatic next-page prefetch at the row soft ceiling", async () => {
		const listPrefix = vi.fn<BuckyApi["listPrefix"]>(async () => twoRowPartialPage());
		await renderWithMockApi({
			config: { rowSoftCeiling: 2 },
			api: { listPrefix },
		});
		const user = userEvent.setup();

		await screen.findByText("a.log");
		expect(await screen.findByText("Load more rows?")).toBeInTheDocument();
		await user.keyboard("{Escape}");
		expect(screen.queryByText("Load more rows?")).not.toBeInTheDocument();
		listPrefix.mockClear();

		fireEvent.scroll(makeScrollableNearEnd(screen.getByLabelText("Object list")));

		expect(await screen.findByText("Load more rows?")).toBeInTheDocument();
		expect(listPrefix).not.toHaveBeenCalled();
	});

	it("does not start load-all when the current rows are already at the soft ceiling", async () => {
		const listPrefix = vi.fn<BuckyApi["listPrefix"]>(async () =>
			loadAllResult({
				rows: [loadAllObjectRow("a.bin", 1), loadAllObjectRow("b.bin", 2)],
				continuationToken: "page-2",
				isTruncated: true,
				statusMessage: "Loaded first page.",
			}),
		);
		await renderWithMockApi({
			config: { rowSoftCeiling: 2 },
			api: { listPrefix },
		});
		const user = userEvent.setup();

		await screen.findByText("a.bin");
		expect(await screen.findByText("Load more rows?")).toBeInTheDocument();
		await user.click(screen.getByRole("button", { name: "Keep current limit" }));
		await waitFor(() => expect(screen.queryByRole("dialog", { name: "Load more rows?" })).not.toBeInTheDocument());
		listPrefix.mockClear();

		await confirmLoadAllRows(user, await openLoadAllRowsDialog(user));

		expect(await screen.findByText("Load more rows?")).toBeInTheDocument();
		expect(listPrefix).not.toHaveBeenCalled();
	});
});

describe("object list row soft-ceiling prompt", () => {
	it("requires a higher row soft ceiling before enabling persistence", async () => {
		const { api } = await renderWithMockApi({
			config: { rowSoftCeiling: 2 },
			api: { directJump: directJumpToLargePartialPrefix() },
		});
		const user = userEvent.setup();

		await openLargePartialPrefix(user);
		const ceilingInput = screen.getByLabelText("Maximum rows to load");
		expect(ceilingInput).toHaveFocus();
		await enterRowSoftCeiling(user, "2");

		expect(screen.getByRole("button", { name: "Increase limit" })).toBeDisabled();
		await user.keyboard("{Enter}");
		expect(ceilingInput).toHaveFocus();
		expect(api.setRowSoftCeiling).not.toHaveBeenCalled();

		await enterRowSoftCeiling(user, "6000");
		await user.keyboard("{Enter}");

		await waitFor(() => expect(api.setRowSoftCeiling).toHaveBeenCalledWith(6000));
	});
});

describe("object list row soft-ceiling persistence", () => {
	it("keeps the row soft-ceiling dialog open when persistence fails", async () => {
		const savedSnapshot = makeSnapshot(makeState());
		savedSnapshot.config.rowSoftCeiling = 6000;
		const { api } = await renderWithMockApi({
			config: { rowSoftCeiling: 2 },
			api: {
				directJump: directJumpToLargePartialPrefix(),
				setRowSoftCeiling: vi
					.fn<SetRowSoftCeiling>()
					.mockRejectedValueOnce(new Error("Config store unavailable."))
					.mockResolvedValueOnce(savedSnapshot),
			},
		});
		const user = userEvent.setup();
		const rejections = trackUnhandledRejections();
		try {
			await openLargePartialPrefix(user);

			await enterRowSoftCeiling(user, "6000");
			await user.click(screen.getByRole("button", { name: "Increase limit" }));

			await waitFor(() => expect(api.setRowSoftCeiling).toHaveBeenCalledWith(6000));
			await waitFor(() =>
				expect(screen.getByText("Couldn’t save the row limit: Config store unavailable.")).toBeInTheDocument(),
			);
			expect(screen.getAllByText("Couldn’t save the row limit: Config store unavailable.")).toHaveLength(1);
			expect(screen.getByRole("dialog", { name: "Load more rows?" })).toBeInTheDocument();
			expect(screen.getByLabelText("Maximum rows to load")).toHaveValue(6000);

			await user.click(screen.getByRole("button", { name: "Increase limit" }));

			await waitFor(() => expect(api.setRowSoftCeiling).toHaveBeenCalledTimes(2));
			expect(screen.queryByRole("dialog", { name: "Load more rows?" })).not.toBeInTheDocument();
			await nextTick();
			expect(rejections.unhandled).toEqual([]);
		} finally {
			rejections.stop();
		}
	});

	it("keeps the saving decision and value stable until persistence settles", async () => {
		const pending = Promise.withResolvers<Awaited<ReturnType<SetRowSoftCeiling>>>();
		const nextSnapshot = makeSnapshot(makeState());
		nextSnapshot.config.rowSoftCeiling = 6000;
		const { api } = await renderWithMockApi({
			config: { rowSoftCeiling: 2 },
			api: {
				directJump: directJumpToLargePartialPrefix(),
				setRowSoftCeiling: vi.fn<SetRowSoftCeiling>(() => pending.promise),
			},
		});
		const user = userEvent.setup();

		await openLargePartialPrefix(user);
		await enterRowSoftCeiling(user, "6000");
		await user.keyboard("{Enter}");

		await waitFor(() => expect(api.setRowSoftCeiling).toHaveBeenCalledWith(6000));
		const savingButton = screen.getByRole("button", { name: "Saving row limit" });
		expect(savingButton).toBeDisabled();
		expect(savingButton).toHaveTextContent("Saving limit");
		expect(within(savingButton).getByRole("status")).toBeInTheDocument();
		expect(screen.getByLabelText("Maximum rows to load")).toBeDisabled();
		expect(screen.getByLabelText("Maximum rows to load")).toHaveValue(6000);

		await user.keyboard("{Escape}");

		expect(screen.getByRole("dialog", { name: "Load more rows?" })).toBeInTheDocument();

		await act(async () => {
			pending.resolve(nextSnapshot);
			await pending.promise;
		});

		await waitFor(() => expect(screen.queryByRole("dialog", { name: "Load more rows?" })).not.toBeInTheDocument());
	});

	it("does not restore stale active tabs after row soft-ceiling persistence", async () => {
		const staleSnapshot = makeActiveTabSwitchSnapshot(makeState());
		staleSnapshot.config.rowSoftCeiling = 6000;
		const { api } = await renderWithMockApi({
			config: { rowSoftCeiling: 2 },
			api: {
				directJump: directJumpToLargePartialPrefix(),
				setRowSoftCeiling: vi.fn<SetRowSoftCeiling>(async () => staleSnapshot),
			},
		});
		const user = userEvent.setup();

		await openLargePartialPrefix(user);

		await enterRowSoftCeiling(user, "6000");
		await user.click(screen.getByRole("button", { name: "Increase limit" }));

		await waitFor(() => expect(api.setRowSoftCeiling).toHaveBeenCalledWith(6000));
		expect(screen.queryByRole("dialog", { name: "Load more rows?" })).not.toBeInTheDocument();
		expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("logs/");
	});
});
