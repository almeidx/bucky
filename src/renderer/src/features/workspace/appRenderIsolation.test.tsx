import { screen } from "@testing-library/dom";
/* @vitest-environment happy-dom */
// Pins what re-renders with the whole app mounted, where a subscription in the
// app root re-renders it and cascades through every counter below. `app: 0` is
// the assertion that matters in every case: once the root re-renders, nothing
// below it can be isolated.
import { act, waitFor } from "@testing-library/react";
import type { ComponentProps } from "react";
import { describe, expect, it, vi } from "vitest";
import type { ConnectionId, OperationId, TransferId, TransferItem } from "../../../../shared/types.js";
import { openCommandPalette } from "../../state/commandPaletteStore.js";
import { showContextMenu } from "../../state/contextMenuStore.js";
import { setDialog } from "../../state/dialogStore.js";
import { setInspector } from "../../state/objectDetailsStore.js";
import { setFocusedRowId } from "../../state/objectListFocusStore.js";
import { setObjectPage } from "../../state/objectPageStore.js";
import { getRendererSnapshot, setRendererSnapshot } from "../../state/rendererSnapshotStore.js";
import { setLoadAllRequest, setPageListRequest } from "../../state/requestLifecycleStore.js";
import { dismissWarning, setTransfers } from "../../state/transferActivityStore.js";
import { installAppTestHooks, makeSnapshot, makeState, renderWithMockApi } from "../../test/appTestHarness.js";

interface RenderCounts {
	app: number;
	browserPanel: number;
	contentGrid: number;
	inspectorPanel: number;
	sidebar: number;
	statusBar: number;
	statusWarnings: number;
	toolbar: number;
	transferDrawer: number;
	workspace: number;
}

const counts = vi.hoisted(() => ({
	app: 0,
	browserPanel: 0,
	contentGrid: 0,
	inspectorPanel: 0,
	sidebar: 0,
	statusBar: 0,
	statusWarnings: 0,
	toolbar: 0,
	transferDrawer: 0,
	workspace: 0,
}));

vi.mock("./Workspace.js", async (importOriginal) => {
	const actual = await importOriginal<typeof import("./Workspace.js")>();
	return {
		Workspace: () => {
			counts.workspace += 1;
			return actual.Workspace();
		},
	};
});
vi.mock("./toolbar/WorkspaceToolbar.js", async (importOriginal) => {
	const actual = await importOriginal<typeof import("./toolbar/WorkspaceToolbar.js")>();
	return {
		WorkspaceToolbar: () => {
			counts.toolbar += 1;
			return actual.WorkspaceToolbar();
		},
	};
});
vi.mock("./WorkspaceContentGrid.js", async (importOriginal) => {
	const actual = await importOriginal<typeof import("./WorkspaceContentGrid.js")>();
	return {
		WorkspaceContentGrid: () => {
			counts.contentGrid += 1;
			return actual.WorkspaceContentGrid();
		},
	};
});
vi.mock("./WorkspaceTransferDrawer.js", async (importOriginal) => {
	const actual = await importOriginal<typeof import("./WorkspaceTransferDrawer.js")>();
	return {
		WorkspaceTransferDrawer: () => {
			counts.transferDrawer += 1;
			return actual.WorkspaceTransferDrawer();
		},
	};
});
vi.mock("./StatusWarningStack.js", async (importOriginal) => {
	const actual = await importOriginal<typeof import("./StatusWarningStack.js")>();
	return {
		...actual,
		StatusWarningStack: (props: ComponentProps<typeof actual.StatusWarningStack>) => {
			counts.statusWarnings += 1;
			return actual.StatusWarningStack(props);
		},
	};
});
vi.mock("./Sidebar.js", async (importOriginal) => {
	const actual = await importOriginal<typeof import("./Sidebar.js")>();
	return {
		...actual,
		Sidebar: (props: ComponentProps<typeof actual.Sidebar>) => {
			counts.sidebar += 1;
			return actual.Sidebar(props);
		},
	};
});
vi.mock("../browser-panel/BrowserPanel.js", async (importOriginal) => {
	const actual = await importOriginal<typeof import("../browser-panel/BrowserPanel.js")>();
	return {
		BrowserPanel: (props: ComponentProps<typeof actual.BrowserPanel>) => {
			counts.browserPanel += 1;
			return actual.BrowserPanel(props);
		},
	};
});
vi.mock("../browser-panel/BrowserStatusBar.js", async (importOriginal) => {
	const actual = await importOriginal<typeof import("../browser-panel/BrowserStatusBar.js")>();
	return {
		BrowserStatusBar: (props: ComponentProps<typeof actual.BrowserStatusBar>) => {
			counts.statusBar += 1;
			return actual.BrowserStatusBar(props);
		},
	};
});
vi.mock("../inspector/InspectorPanel.js", async (importOriginal) => {
	const actual = await importOriginal<typeof import("../inspector/InspectorPanel.js")>();
	return {
		InspectorPanel: (props: ComponentProps<typeof actual.InspectorPanel>) => {
			counts.inspectorPanel += 1;
			return actual.InspectorPanel(props);
		},
	};
});
vi.mock("../../App.js", async (importOriginal) => {
	const actual = await importOriginal<typeof import("../../App.js")>();
	return {
		default: () => {
			counts.app += 1;
			return actual.default();
		},
	};
});

const noRenders: RenderCounts = {
	app: 0,
	browserPanel: 0,
	contentGrid: 0,
	inspectorPanel: 0,
	sidebar: 0,
	statusBar: 0,
	statusWarnings: 0,
	toolbar: 0,
	transferDrawer: 0,
	workspace: 0,
};

const transfer: TransferItem = {
	id: "transfer_app" as TransferId,
	operationId: "op_app" as OperationId,
	kind: "download",
	status: "running",
	connectionId: "connection-app" as ConnectionId,
	bucket: "app-bucket",
	key: "logs/app.log",
	bytesDone: 1,
	bytesTotal: 10,
	attempts: 1,
	message: "Downloading",
};

installAppTestHooks();

describe("app render isolation", () => {
	it("re-renders only the browser status bar for a load-all progress tick", async () => {
		expect(await measure(() => setLoadAllRequest({ requestId: "load-all", loadedCount: 1, canceling: false }))).toEqual(
			{ ...noRenders, statusBar: 1 },
		);
	});

	it("re-renders only the toolbar and status bar for a page list request", async () => {
		expect(await measure(() => setPageListRequest({ requestId: "list-1", kind: "refresh", canceling: false }))).toEqual(
			{ ...noRenders, statusBar: 1, toolbar: 1 },
		);
	});

	it("re-renders only the transfer drawer for a transfer progress tick", async () => {
		expect(await measure(() => setTransfers([transfer]))).toEqual({
			...noRenders,
			transferDrawer: 1,
		});
	});

	// The dialog and the palette render themselves from their own subscriptions,
	// so nothing outside them has to re-render to put them on screen.
	it("re-renders nothing outside the overlay when a dialog opens", async () => {
		expect(await measure(() => setDialog({ kind: "connection" }))).toEqual(noRenders);
	});

	it("re-renders nothing outside the overlay when the command palette opens", async () => {
		expect(await measure(() => openCommandPalette())).toEqual(noRenders);
	});

	// The app root and the workspace shell hold no listing state, so a new page of
	// rows repaints only the views that render rows. Before the action graph read
	// the page when the action runs, this re-rendered all ten.
	it("re-renders only the row views for a new object page", async () => {
		expect(await measure(() => setObjectPage((current) => ({ ...current, status: "Loaded." })))).toEqual({
			...noRenders,
			browserPanel: 1,
			contentGrid: 1,
			inspectorPanel: 1,
			sidebar: 1,
			statusBar: 1,
			toolbar: 1,
		});
	});

	// Row focus never leaves the table, so the sidebar and the toolbar stay put.
	it("re-renders only the table views when the focused row changes", async () => {
		expect(await measure(() => setFocusedRowId("object:logs/app.log"))).toEqual({
			...noRenders,
			browserPanel: 1,
			contentGrid: 1,
			inspectorPanel: 1,
			statusBar: 1,
		});
	});

	it("re-renders only the inspector panel for inspector details", async () => {
		expect(
			await measure(() =>
				setInspector({
					bucket: "app-bucket",
					key: "logs/app.log",
					escapedKey: "logs/app.log",
					s3Uri: "s3://app-bucket/logs/app.log",
					metadata: {},
				}),
			),
		).toEqual({ ...noRenders, inspectorPanel: 1 });
	});

	// A tab edit is the one update that legitimately reaches most of the shell —
	// the prefix, the filter and the sort all live on the tab. What it must not do
	// is re-render the root, which holds nothing that reads it.
	it("re-renders the tab-bound views but not the app root when the active tab changes", async () => {
		expect(
			await measure(() => {
				const snapshot = getRendererSnapshot();
				const [tab, ...rest] = snapshot?.state.tabs ?? [];
				if (!snapshot || !tab) {
					throw new Error("The mock snapshot has no tabs to edit.");
				}
				setRendererSnapshot({
					...snapshot,
					state: { ...snapshot.state, tabs: [{ ...tab, filterText: "app" }, ...rest] },
				});
			}),
		).toEqual({
			...noRenders,
			browserPanel: 1,
			contentGrid: 1,
			inspectorPanel: 1,
			sidebar: 1,
			statusBar: 1,
			statusWarnings: 1,
			toolbar: 1,
			transferDrawer: 1,
			workspace: 1,
		});
	});

	// The context menu renders itself from its own subscription, and the actions
	// it runs read the open menu when the user picks an item. Opening one used to
	// re-render all ten: the action graph held the menu so its handlers could
	// close over it.
	it("re-renders nothing outside the overlay when a context menu opens", async () => {
		expect(
			await measure(() => {
				const tab = getRendererSnapshot()?.state.tabs[0];
				if (!tab?.connectionId || !tab.bucket) {
					throw new Error("The mock snapshot has no bucket tab to open a menu on.");
				}
				showContextMenu({
					x: 24,
					y: 24,
					source: {
						tabId: tab.id,
						connectionId: tab.connectionId,
						bucket: tab.bucket,
						prefix: tab.prefix,
					},
					rows: [],
				});
			}),
		).toEqual(noRenders);
	});

	it("re-renders only the warning stack when a status warning is dismissed", async () => {
		const snapshot = makeSnapshot(makeState());
		const connection = { ...snapshot.config.connections[0]!, skipTlsVerify: true };
		expect(
			await measure(() => dismissWarning(`connection:${connection.id}:tls:${connection.updatedAt}`), {
				config: { connections: [connection] },
			}),
		).toEqual({ ...noRenders, statusWarnings: 1 });
	});

	it("re-renders only the drawer and its toolbar toggle when the drawer is toggled", async () => {
		expect(await measure(() => toggleLayoutFlag("transferDrawerOpen"))).toEqual({
			...noRenders,
			toolbar: 1,
			transferDrawer: 1,
		});
	});

	it("re-renders nothing outside the panel when diagnostics opens", async () => {
		expect(await measure(() => toggleLayoutFlag("diagnosticsOpen"))).toEqual(noRenders);
	});
});

async function measure(run: () => void, options: Parameters<typeof renderWithMockApi>[0] = {}): Promise<RenderCounts> {
	await renderWithMockApi(options);
	await waitFor(() => expect(screen.getByRole("toolbar", { name: "Object browser" })).toBeTruthy());
	for (const key of Object.keys(counts) as (keyof RenderCounts)[]) {
		counts[key] = 0;
	}

	await act(async () => {
		run();
		await Promise.resolve();
	});

	return { ...counts };
}

function toggleLayoutFlag(flag: "diagnosticsOpen" | "transferDrawerOpen"): void {
	setRendererSnapshot((current) =>
		current
			? {
					...current,
					state: {
						...current.state,
						layout: { ...current.state.layout, [flag]: !current.state.layout[flag] },
					},
				}
			: current,
	);
}
