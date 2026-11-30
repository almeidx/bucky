/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import type { AppState, RendererSnapshot } from "../../../../../shared/types.js";
import {
	connectionId,
	installAppTestHooks,
	makeActiveTabSwitchSnapshot,
	renderWithMockApi,
	nextTick,
	trackUnhandledRejections,
	makeState,
} from "../../../test/appTestHarness.js";

type ListPrefix = BuckyApi["listPrefix"];

function historyBackState(): AppState {
	return makeState({
		prefix: "configs/",
		historyBack: [{ connectionId, bucket: "example-backups", prefix: "" }],
		historyForward: [],
		selectedKeys: ["configs/item.json"],
		sort: { column: "name", direction: "desc", complete: true },
		loaded: true,
	});
}

function historyForwardState(): AppState {
	return makeState({
		prefix: "",
		historyBack: [],
		historyForward: [{ connectionId, bucket: "example-backups", prefix: "configs/" }],
		selectedKeys: ["root-item.json"],
		sort: { column: "name", direction: "desc", complete: true },
		loaded: true,
	});
}

function historyListPrefix() {
	return vi.fn<ListPrefix>(async (request) => ({
		bucket: request.bucket,
		prefix: request.prefix,
		rows:
			request.prefix === "configs/"
				? [
						{
							id: "object:configs/item.json",
							type: "object" as const,
							key: "configs/item.json",
							displayName: "item.json",
							size: 128,
						},
					]
				: [
						{
							id: "object:root-item.json",
							type: "object" as const,
							key: "root-item.json",
							displayName: "root-item.json",
							size: 256,
						},
					],
		isTruncated: false,
		loadedCount: 1,
		statusMessage: "End of prefix.",
	}));
}

interface HistoryPersistenceCase {
	direction: string;
	state: () => AppState;
	visibleRow: string;
	absentRow: string;
	expectedTab: Record<string, unknown>;
	expectedPath: string;
}

const persistenceFailureCases: HistoryPersistenceCase[] = [
	{
		direction: "Back",
		state: historyBackState,
		visibleRow: "item.json",
		absentRow: "root-item.json",
		expectedTab: {
			prefix: "",
			loaded: false,
			sort: undefined,
			selectedKeys: [],
			selectedRowIds: [],
			historyBack: [],
			historyForward: [expect.objectContaining({ connectionId, bucket: "example-backups", prefix: "configs/" })],
		},
		expectedPath: "configs/",
	},
	{
		direction: "Forward",
		state: historyForwardState,
		visibleRow: "root-item.json",
		absentRow: "item.json",
		expectedTab: {
			prefix: "configs/",
			loaded: false,
			sort: undefined,
			selectedKeys: [],
			selectedRowIds: [],
			historyBack: [expect.objectContaining({ connectionId, bucket: "example-backups", prefix: "" })],
			historyForward: [],
		},
		expectedPath: "",
	},
];

describe("browser toolbar history navigation flow", () => {
	installAppTestHooks();

	it("tracks prefix history for toolbar Back and Forward navigation", async () => {
		const listPrefix = vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => ({
			bucket: request.bucket,
			prefix: request.prefix,
			rows:
				request.prefix === ""
					? [
							{
								id: "prefix:configs/",
								type: "prefix" as const,
								key: "configs/",
								displayName: "configs",
							},
						]
					: [
							{
								id: `object:${request.prefix}item.json`,
								type: "object" as const,
								key: `${request.prefix}item.json`,
								displayName: "item.json",
								size: 128,
							},
						],
			isTruncated: false,
			loadedCount: 1,
			statusMessage: "End of prefix.",
		}));
		const { api } = await renderWithMockApi({ api: { listPrefix } });
		const user = userEvent.setup();

		await screen.findByText("configs");
		expect(screen.getByLabelText("Back")).toHaveAttribute("aria-disabled", "true");
		expect(screen.getByLabelText("Forward")).toHaveAttribute("aria-disabled", "true");

		vi.mocked(api.updateTab).mockClear();
		listPrefix.mockClear();
		await user.dblClick(screen.getByText("configs"));

		await waitFor(() => expect(listPrefix).toHaveBeenCalledWith(expect.objectContaining({ prefix: "configs/" })));
		await waitFor(() =>
			expect(api.updateTab).toHaveBeenLastCalledWith(
				expect.objectContaining({
					prefix: "configs/",
					historyBack: [
						expect.objectContaining({
							connectionId,
							bucket: "example-backups",
							prefix: "",
						}),
					],
					historyForward: [],
				}),
			),
		);
		expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("configs/");
		expect(screen.getByLabelText("Back")).toBeEnabled();
		expect(screen.getByLabelText("Forward")).toHaveAttribute("aria-disabled", "true");

		vi.mocked(api.updateTab).mockClear();
		listPrefix.mockClear();
		await user.click(screen.getByLabelText("Back"));

		await waitFor(() => expect(listPrefix).toHaveBeenCalledWith(expect.objectContaining({ prefix: "" })));
		await waitFor(() =>
			expect(api.updateTab).toHaveBeenLastCalledWith(
				expect.objectContaining({
					prefix: "",
					historyBack: [],
					historyForward: [
						expect.objectContaining({
							connectionId,
							bucket: "example-backups",
							prefix: "configs/",
						}),
					],
				}),
			),
		);
		expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("");
		expect(screen.getByLabelText("Back")).toHaveAttribute("aria-disabled", "true");
		expect(screen.getByLabelText("Forward")).toBeEnabled();

		vi.mocked(api.updateTab).mockClear();
		listPrefix.mockClear();
		await user.click(screen.getByLabelText("Forward"));

		await waitFor(() => expect(listPrefix).toHaveBeenCalledWith(expect.objectContaining({ prefix: "configs/" })));
		await waitFor(() =>
			expect(api.updateTab).toHaveBeenLastCalledWith(
				expect.objectContaining({
					prefix: "configs/",
					historyBack: [
						expect.objectContaining({
							connectionId,
							bucket: "example-backups",
							prefix: "",
						}),
					],
					historyForward: [],
				}),
			),
		);
		expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("configs/");
	});

	it.each(persistenceFailureCases)(
		"clears the previous rows while toolbar $direction loads its persisted destination",
		async ({ direction, state, visibleRow, absentRow }) => {
			const listPrefix = historyListPrefix();
			const { api } = await renderWithMockApi({ appState: state(), api: { listPrefix } });
			const user = userEvent.setup();
			const objectList = await screen.findByRole("grid", { name: "Object list" });
			await within(objectList).findByText(visibleRow);
			const destination = Promise.withResolvers<Awaited<ReturnType<BuckyApi["listPrefix"]>>>();
			listPrefix.mockImplementationOnce(() => destination.promise);
			vi.mocked(api.updateTab).mockClear();
			const button = screen.getByLabelText(direction);

			await user.click(button);

			const targetPrefix = direction === "Back" ? "" : "configs/";
			await waitFor(() => expect(screen.getByLabelText("Path or S3 URI")).toHaveValue(targetPrefix));
			expect(button).toHaveFocus();
			expect(button).toHaveAttribute("aria-disabled", "true");
			expect(objectList).toHaveAttribute("aria-busy", "true");
			expect(within(objectList).queryByText(visibleRow)).not.toBeInTheDocument();

			await act(async () => {
				destination.resolve({
					bucket: "example-backups",
					prefix: targetPrefix,
					rows: [
						{
							id: `object:${targetPrefix}${absentRow}`,
							type: "object",
							key: `${targetPrefix}${absentRow}`,
							displayName: absentRow,
							size: 128,
						},
					],
					isTruncated: false,
					loadedCount: 1,
					statusMessage: "End of prefix.",
				});
				await destination.promise;
			});

			expect(await within(objectList).findByText(absentRow)).toBeInTheDocument();
			expect(button).toHaveFocus();
		},
	);

	it.each(persistenceFailureCases)(
		"surfaces toolbar $direction persistence failures without loading the history prefix",
		async ({ direction, state, visibleRow, absentRow, expectedTab, expectedPath }) => {
			const listPrefix = historyListPrefix();
			const { api } = await renderWithMockApi({ appState: state(), api: { listPrefix } });
			const user = userEvent.setup();
			const objectList = await screen.findByRole("grid", { name: "Object list" });
			await within(objectList).findByText(visibleRow);
			await waitFor(() => expect(api.updateTab).toHaveBeenCalled());
			vi.mocked(api.updateTab).mockClear();
			listPrefix.mockClear();
			vi.mocked(api.updateTab).mockRejectedValueOnce(new Error("State store unavailable."));
			const rejections = trackUnhandledRejections();
			try {
				await user.click(screen.getByLabelText(direction));

				await waitFor(() => expect(api.updateTab).toHaveBeenLastCalledWith(expect.objectContaining(expectedTab)));
				expect(screen.getAllByText("Navigation update failed: State store unavailable.").length).toBeGreaterThan(0);
				expect(screen.getByLabelText("Path or S3 URI")).toHaveValue(expectedPath);
				expect(within(objectList).getByText(visibleRow)).toBeInTheDocument();
				expect(screen.queryByText(absentRow)).not.toBeInTheDocument();
				expect(listPrefix).not.toHaveBeenCalled();
				await nextTick();
				expect(rejections.unhandled).toEqual([]);
			} finally {
				rejections.stop();
			}
		},
	);

	it("does not surface toolbar Back persistence failures after active tab changes", async () => {
		let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
		const navigationUpdate = Promise.withResolvers<AppState>();
		const initialState = historyBackState();
		const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
		const listPrefix = historyListPrefix();
		const { api } = await renderWithMockApi({
			appState: initialState,
			api: {
				listPrefix,
				onSnapshotChanged: vi.fn<BuckyApi["onSnapshotChanged"]>((callback) => {
					pushSnapshot = callback;
					return () => undefined;
				}),
			},
		});
		const user = userEvent.setup();
		await screen.findByText("item.json");
		await waitFor(() => expect(pushSnapshot).toBeDefined());
		vi.mocked(api.updateTab).mockClear();
		listPrefix.mockClear();
		vi.mocked(api.updateTab).mockImplementationOnce(() => navigationUpdate.promise);

		await user.click(screen.getByLabelText("Back"));

		await waitFor(() =>
			expect(api.updateTab).toHaveBeenLastCalledWith(
				expect.objectContaining({
					prefix: "",
					loaded: false,
					sort: undefined,
					selectedKeys: [],
					selectedRowIds: [],
					historyBack: [],
					historyForward: [
						expect.objectContaining({
							connectionId,
							bucket: "example-backups",
							prefix: "configs/",
						}),
					],
				}),
			),
		);
		act(() => {
			pushSnapshot?.(switchedSnapshot);
		});
		await act(async () => {
			navigationUpdate.reject(new Error("State store unavailable."));
			await navigationUpdate.promise.catch(() => undefined);
		});

		expect(
			await screen.findByText("Navigation context changed. Repeat the navigation to continue."),
		).toBeInTheDocument();
		expect(screen.queryByText("Navigation update failed: State store unavailable.")).not.toBeInTheDocument();
		expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
		expect(screen.queryByText("root-item.json")).not.toBeInTheDocument();
		expect(listPrefix).not.toHaveBeenCalled();
	});
});
