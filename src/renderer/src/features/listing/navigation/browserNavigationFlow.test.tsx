/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { userEvent, type UserEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import type { AppState, BrowseTabState, RendererSnapshot } from "../../../../../shared/types.js";
import {
	connectionId,
	installAppTestHooks,
	makeState,
	renderWithMockApi,
	makeActiveTabSwitchSnapshot,
	nextTick,
	trackUnhandledRejections,
} from "../../../test/appTestHarness.js";

type ListPrefix = BuckyApi["listPrefix"];
type ListPrefixRequest = Parameters<ListPrefix>[0];
type ListPrefixResult = Awaited<ReturnType<ListPrefix>>;
type ListPrefixMock = ReturnType<typeof parentNavigationListPrefix>;

function parentNavigationState(selectedKey = "configs/database/item.json"): AppState {
	return makeState({
		prefix: "configs/database/",
		selectedKeys: [selectedKey],
		sort: { column: "name", direction: "desc", complete: true },
		loaded: true,
	});
}

function parentNavigationListPrefix() {
	return vi.fn<ListPrefix>(async (request) => parentNavigationResult(request));
}

function parentNavigationResult(request: ListPrefixRequest): ListPrefixResult {
	return {
		bucket: request.bucket,
		prefix: request.prefix,
		rows: [
			{
				id: `object:${request.prefix}item.json`,
				type: "object",
				key: `${request.prefix}item.json`,
				displayName: `${request.prefix || "root-"}item.json`,
				size: 128,
			},
		],
		isTruncated: false,
		loadedCount: 1,
		statusMessage: "End of prefix.",
	};
}

function parentNavigationTargetState(state: AppState): AppState {
	return {
		...state,
		tabs: [parentNavigationTargetTab(state.tabs[0]!)],
	};
}

function parentNavigationTargetTab(tab: BrowseTabState): BrowseTabState {
	return {
		...tab,
		prefix: "configs/",
		sort: undefined,
		selectedKeys: [],
		selectedRowIds: [],
		loaded: false,
		historyBack: [
			{
				connectionId,
				bucket: "example-backups",
				prefix: "configs/database/",
			},
		],
		historyForward: [],
	};
}

async function renderParentNavigationWithSnapshotControl(
	state: AppState,
	listPrefix: ListPrefixMock,
): Promise<{ api: BuckyApi; switchActiveTab: () => void }> {
	let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
	const switchedSnapshot = makeActiveTabSwitchSnapshot(state);
	const { api } = await renderWithMockApi({
		appState: state,
		api: {
			listPrefix,
			onSnapshotChanged: vi.fn<BuckyApi["onSnapshotChanged"]>((callback) => {
				pushSnapshot = callback;
				return () => undefined;
			}),
		},
	});
	await waitFor(() =>
		expect(listPrefix).toHaveBeenCalledWith(expect.objectContaining({ prefix: "configs/database/" })),
	);
	await waitFor(() => expect(api.updateTab).toHaveBeenCalled());
	await waitFor(() => expect(pushSnapshot).toBeDefined());
	vi.mocked(api.updateTab).mockClear();
	listPrefix.mockClear();

	return {
		api,
		switchActiveTab(): void {
			act(() => {
				pushSnapshot?.(switchedSnapshot);
			});
		},
	};
}

interface NavigationPersistenceCase {
	label: string;
	prepare: () => Promise<{ api: BuckyApi; listPrefix: ListPrefixMock }>;
	trigger: (user: UserEvent) => Promise<void>;
	expectedTab: Record<string, unknown>;
	expectedPath: string;
	visibleRow: string;
}

interface PrefixActivationCase {
	label: string;
	trigger: (user: UserEvent, row: HTMLElement, objectList: HTMLElement) => Promise<void>;
}

const prefixActivationCases: PrefixActivationCase[] = [
	{
		label: "double-click",
		async trigger(user, row) {
			await user.dblClick(row);
		},
	},
	{
		label: "Enter",
		async trigger(user, row, objectList) {
			await user.click(row);
			await waitFor(() => expect(objectList).toHaveFocus());
			await user.keyboard("{Enter}");
		},
	},
];

const persistenceFailureCases: NavigationPersistenceCase[] = [
	{
		label: "toolbar Up",
		async prepare() {
			const listPrefix = parentNavigationListPrefix();
			const { api } = await renderWithMockApi({
				appState: parentNavigationState(),
				api: { listPrefix },
			});
			await waitFor(() =>
				expect(listPrefix).toHaveBeenCalledWith(expect.objectContaining({ prefix: "configs/database/" })),
			);
			return { api, listPrefix };
		},
		async trigger(user) {
			await user.click(screen.getByLabelText("Up one level"));
		},
		expectedTab: { prefix: "configs/", sort: undefined, selectedKeys: [] },
		expectedPath: "configs/database/",
		visibleRow: "configs/database/item.json",
	},
	{
		label: "prefix double-click",
		async prepare() {
			const { api } = await renderWithMockApi();
			await screen.findByText("configs");
			return { api, listPrefix: vi.mocked(api.listPrefix) };
		},
		async trigger() {
			fireEvent.doubleClick(screen.getByText("configs"));
		},
		expectedTab: {
			prefix: "configs/",
			historyBack: [expect.objectContaining({ connectionId, bucket: "example-backups", prefix: "" })],
		},
		expectedPath: "",
		visibleRow: "manifest.json",
	},
];

describe("browser navigation flow", () => {
	installAppTestHooks();

	it("navigates to the parent prefix from the toolbar Up button", async () => {
		const listPrefix = parentNavigationListPrefix();
		const state = parentNavigationState();
		const { api } = await renderWithMockApi({ appState: state, api: { listPrefix } });
		const user = userEvent.setup();

		await waitFor(() =>
			expect(listPrefix).toHaveBeenCalledWith(expect.objectContaining({ prefix: "configs/database/" })),
		);
		const upButton = screen.getByLabelText("Up one level");
		expect(upButton).toBeEnabled();

		vi.mocked(api.updateTab).mockClear();
		listPrefix.mockClear();
		await user.click(upButton);

		await waitFor(() => expect(listPrefix).toHaveBeenCalledWith(expect.objectContaining({ prefix: "configs/" })));
		await waitFor(() =>
			expect(api.updateTab).toHaveBeenLastCalledWith(
				expect.objectContaining({
					prefix: "configs/",
					sort: undefined,
					selectedKeys: [],
					loaded: true,
				}),
			),
		);
		expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("configs/");
	});

	it("keeps the toolbar Up button disabled at bucket root", async () => {
		await renderWithMockApi();

		await screen.findByText("manifest.json");

		expect(screen.getByLabelText("Up one level")).toHaveAttribute("aria-disabled", "true");
	});

	it("clears the previous prefix rows after Up persists and retains focus when Up becomes unavailable", async () => {
		const rootPrefix = Promise.withResolvers<ListPrefixResult>();
		const listPrefix = vi.fn<ListPrefix>((request) =>
			request.prefix === "" ? rootPrefix.promise : Promise.resolve(parentNavigationResult(request)),
		);
		const state = makeState({
			prefix: "configs/",
			selectedKeys: ["configs/item.json"],
			loaded: true,
		});
		await renderWithMockApi({ appState: state, api: { listPrefix } });
		const user = userEvent.setup();
		const objectList = await screen.findByRole("grid", { name: "Object list" });
		await within(objectList).findByText("configs/item.json");
		const upButton = screen.getByLabelText("Up one level");

		await user.click(upButton);

		await waitFor(() => expect(screen.getByLabelText("Path or S3 URI")).toHaveValue(""));
		expect(upButton).toHaveAttribute("aria-disabled", "true");
		expect(upButton).toHaveFocus();
		expect(objectList).toHaveAttribute("aria-busy", "true");
		expect(within(objectList).queryByText("configs/item.json")).not.toBeInTheDocument();
		expect(screen.getAllByText("Loading prefix.").length).toBeGreaterThan(0);
		const statusBar = screen.getByLabelText("Browser status");
		expect(within(statusBar).queryByText("Loading items")).not.toBeInTheDocument();
		expect(within(statusBar).queryByText("Loading", { exact: true })).not.toBeInTheDocument();

		await act(async () => {
			rootPrefix.resolve(
				parentNavigationResult({
					bucket: "example-backups",
					connectionId,
					prefix: "",
					requestId: "navigation-root",
				}),
			);
			await rootPrefix.promise;
		});

		expect(await within(objectList).findByText("root-item.json")).toBeInTheDocument();
		expect(upButton).toHaveFocus();
	});

	it.each(prefixActivationCases)(
		"keeps table focus while a $label destination replaces the previous rows",
		async ({ trigger }) => {
			const targetPrefix = Promise.withResolvers<ListPrefixResult>();
			const { api } = await renderWithMockApi();
			const user = userEvent.setup();
			const objectList = await screen.findByRole("grid", { name: "Object list" });
			await within(objectList).findByText("manifest.json");
			vi.mocked(api.listPrefix).mockImplementationOnce(() => targetPrefix.promise);

			await trigger(user, within(objectList).getByText("configs"), objectList);

			await waitFor(() => expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("configs/"));
			expect(objectList).toHaveFocus();
			expect(objectList).toHaveAttribute("aria-busy", "true");
			expect(within(objectList).queryByText("manifest.json")).not.toBeInTheDocument();

			await act(async () => {
				targetPrefix.resolve({
					bucket: "example-backups",
					prefix: "configs/",
					rows: [
						{
							id: "object:configs/target-item.json",
							type: "object",
							key: "configs/target-item.json",
							displayName: "target-item.json",
							size: 128,
						},
					],
					isTruncated: false,
					loadedCount: 1,
					statusMessage: "End of prefix.",
				});
				await targetPrefix.promise;
			});

			expect(await within(objectList).findByText("target-item.json")).toBeInTheDocument();
			expect(objectList).toHaveFocus();
		},
	);

	it("enters a prefix on the first double-click while the selection write is still in flight", async () => {
		const { api } = await renderWithMockApi();
		const user = userEvent.setup();
		const objectList = await screen.findByRole("grid", { name: "Object list" });
		await within(objectList).findByText("configs");
		await waitFor(() => expect(api.updateTab).toHaveBeenCalled());
		const applyTab = vi.mocked(api.updateTab).getMockImplementation()!;
		vi.mocked(api.updateTab).mockImplementation(async (tab) => {
			await applyTab(tab);
			await new Promise((resolve) => setTimeout(resolve, 20));
			return (await api.snapshot()).state;
		});

		await user.dblClick(within(objectList).getByText("configs"));

		await waitFor(() => expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("configs/"));
		await waitFor(async () =>
			expect((await api.snapshot()).state.tabs[0]).toMatchObject({
				prefix: "configs/",
				loaded: true,
			}),
		);
		expect(
			screen.queryByText("Navigation context changed. Repeat the navigation to continue."),
		).not.toBeInTheDocument();
		expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("configs/");
	});

	it.each(persistenceFailureCases)(
		"surfaces $label persistence failures without loading the target prefix",
		async ({ prepare, trigger, expectedTab, expectedPath, visibleRow }) => {
			const { api, listPrefix } = await prepare();
			const user = userEvent.setup();
			vi.mocked(api.updateTab).mockClear();
			listPrefix.mockClear();
			vi.mocked(api.updateTab).mockRejectedValueOnce(new Error("State store unavailable."));
			const rejections = trackUnhandledRejections();
			try {
				await trigger(user);

				await waitFor(() => expect(api.updateTab).toHaveBeenLastCalledWith(expect.objectContaining(expectedTab)));
				expect(screen.getAllByText("Navigation update failed: State store unavailable.").length).toBeGreaterThan(0);
				expect(screen.getByLabelText("Path or S3 URI")).toHaveValue(expectedPath);
				expect(within(screen.getByRole("grid", { name: "Object list" })).getByText(visibleRow)).toBeInTheDocument();
				expect(listPrefix).not.toHaveBeenCalled();
				await nextTick();
				expect(rejections.unhandled).toEqual([]);
			} finally {
				rejections.stop();
			}
		},
	);

	it("does not render parent prefix rows after active tab changes during navigation load", async () => {
		const parentPrefix = Promise.withResolvers<ListPrefixResult>();
		const listPrefix = vi.fn<ListPrefix>(async (request) => {
			if (request.prefix === "configs/") {
				return parentPrefix.promise;
			}
			return parentNavigationResult(request);
		});
		const state = parentNavigationState("configs/database/database-item.json");
		const { api, switchActiveTab } = await renderParentNavigationWithSnapshotControl(state, listPrefix);
		const user = userEvent.setup();

		await user.click(screen.getByLabelText("Up one level"));

		await waitFor(() => expect(listPrefix).toHaveBeenLastCalledWith(expect.objectContaining({ prefix: "configs/" })));
		vi.mocked(api.updateTab).mockClear();
		switchActiveTab();
		await act(async () => {
			parentPrefix.resolve({
				bucket: "example-backups",
				prefix: "configs/",
				rows: [
					{
						id: "object:configs/parent-item.json",
						type: "object",
						key: "configs/parent-item.json",
						displayName: "parent-item.json",
						size: 256,
					},
				],
				isTruncated: false,
				loadedCount: 1,
				statusMessage: "End of prefix.",
			});
			await parentPrefix.promise;
		});

		expect(
			await screen.findAllByText("Navigation context changed. Repeat the navigation to continue."),
		).not.toHaveLength(0);
		expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
		expect(screen.queryByText("parent-item.json")).not.toBeInTheDocument();
		expect(api.updateTab).not.toHaveBeenCalled();
	});

	it("does not load parent prefixes after active tab changes during navigation persistence", async () => {
		const navigationUpdate = Promise.withResolvers<AppState>();
		const listPrefix = parentNavigationListPrefix();
		const state = parentNavigationState();
		const targetState = parentNavigationTargetState(state);
		const { api, switchActiveTab } = await renderParentNavigationWithSnapshotControl(state, listPrefix);
		const user = userEvent.setup();
		vi.mocked(api.updateTab).mockImplementationOnce(() => navigationUpdate.promise);

		await user.click(screen.getByLabelText("Up one level"));

		await waitFor(() =>
			expect(api.updateTab).toHaveBeenLastCalledWith(
				expect.objectContaining({
					prefix: "configs/",
					sort: undefined,
					selectedKeys: [],
				}),
			),
		);
		expect(api.updateTab).toHaveBeenCalledTimes(1);
		switchActiveTab();
		await act(async () => {
			navigationUpdate.resolve(targetState);
			await navigationUpdate.promise;
		});

		expect(
			await screen.findByText("Navigation context changed. Repeat the navigation to continue."),
		).toBeInTheDocument();
		expect(listPrefix).not.toHaveBeenCalled();
		expect(screen.queryByText("configs/item.json")).not.toBeInTheDocument();
		expect(screen.queryByText(/Navigation update failed:/u)).not.toBeInTheDocument();
		expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
	});
});
