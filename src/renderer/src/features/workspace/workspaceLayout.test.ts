/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type { AppState } from "../../../../shared/types.js";
import { objectTableRef } from "../../app/focusTargets.js";
import { getObjectPage, setObjectPage } from "../../state/objectPageStore.js";
import { getRendererLayout, setRendererSnapshot } from "../../state/rendererSnapshotStore.js";
import { makeSnapshot, makeState } from "../../test/appTestFixtures.js";
import { installMockApi } from "../../test/appTestRender.js";
import { setDiagnosticsOpen, setInspectorOpen, toggleInspector, toggleTransferDrawer } from "./workspaceLayout.js";

type SetLayout = BuckyApi["setLayout"];
type LayoutState = AppState["layout"];

afterEach(() => {
	document.body.replaceChildren();
	objectTableRef.current = null;
});

describe("workspace layout actions", () => {
	it("ignores inspector updates that change nothing", async () => {
		const api = setup({ inspectorOpen: false });

		await setInspectorOpen(false);

		expect(api.setLayout).not.toHaveBeenCalled();
		expect(getRendererLayout()).toEqual(layout({ inspectorOpen: false }));
	});

	it("ignores layout changes before a snapshot is known", async () => {
		const api = installMockApi();

		await setInspectorOpen(false);
		await toggleInspector();
		await toggleTransferDrawer();
		await setDiagnosticsOpen(true);

		expect(api.setLayout).not.toHaveBeenCalled();
	});

	it("persists inspector updates, applies the returned layout, and hands focus to the object grid", async () => {
		const returned = layout({ inspectorOpen: false, transferDrawerOpen: true });
		const api = setup(
			{ inspectorOpen: true },
			vi.fn<SetLayout>(async () => makeState({}, returned)),
		);
		const { inspectorAction, objectGrid } = renderWorkspace();
		inspectorAction.focus();

		await setInspectorOpen(false);

		expect(api.setLayout).toHaveBeenCalledExactlyOnceWith({
			diagnosticsOpen: false,
			inspectorOpen: false,
			transferDrawerOpen: false,
		});
		expect(getRendererLayout()).toEqual(returned);
		expect(getObjectPage().status).toBe("Ready.");
		expect(objectGrid).toHaveFocus();
	});

	it("leaves focus alone while opening the inspector", async () => {
		setup({ inspectorOpen: false });
		const { inspectorAction } = renderWorkspace();
		inspectorAction.focus();

		await setInspectorOpen(true);

		expect(getRendererLayout()).toEqual(layout({ inspectorOpen: true }));
		expect(inspectorAction).toHaveFocus();
	});

	it("leaves focus owned by another surface alone while closing the inspector", async () => {
		setup({ inspectorOpen: true });
		const { toolbarAction } = renderWorkspace();
		toolbarAction.focus();

		await setInspectorOpen(false);

		expect(toolbarAction).toHaveFocus();
	});

	it("does not steal focus when the user moves to another surface during persistence", async () => {
		const persistence = Promise.withResolvers<AppState>();
		setup(
			{ inspectorOpen: true },
			vi.fn<SetLayout>(() => persistence.promise),
		);
		const { inspectorAction, toolbarAction } = renderWorkspace();
		inspectorAction.focus();

		const closing = setInspectorOpen(false);
		toolbarAction.focus();
		persistence.resolve(makeState({}, layout({ inspectorOpen: false })));
		await closing;

		expect(toolbarAction).toHaveFocus();
	});

	it("persists diagnostics updates with the rest of the layout unchanged", async () => {
		const api = setup({ diagnosticsOpen: false });

		await setDiagnosticsOpen(true);

		expect(api.setLayout).toHaveBeenCalledExactlyOnceWith({
			diagnosticsOpen: true,
			inspectorOpen: true,
			transferDrawerOpen: false,
		});
		expect(getRendererLayout()).toEqual(layout({ diagnosticsOpen: true }));
	});

	it("suppresses diagnostics updates when the requested state is already current", async () => {
		const api = setup({ diagnosticsOpen: true });

		await setDiagnosticsOpen(true);

		expect(api.setLayout).not.toHaveBeenCalled();
	});

	it("serializes diagnostics persistence while a write is pending", async () => {
		const persistence = Promise.withResolvers<AppState>();
		const api = setup(
			{ diagnosticsOpen: false },
			vi.fn<SetLayout>(() => persistence.promise),
		);

		const first = setDiagnosticsOpen(true);
		const duplicate = setDiagnosticsOpen(true);

		expect(api.setLayout).toHaveBeenCalledOnce();
		persistence.resolve(makeState({}, layout({ diagnosticsOpen: true })));
		await Promise.all([first, duplicate]);
		expect(getRendererLayout()).toEqual(layout({ diagnosticsOpen: true }));

		await setDiagnosticsOpen(false);
		expect(api.setLayout).toHaveBeenCalledTimes(2);
	});

	it.each<[string, Partial<LayoutState>, Partial<LayoutState>, () => Promise<void>]>([
		["the inspector closed", { inspectorOpen: true }, { inspectorOpen: false }, toggleInspector],
		["the inspector open", { inspectorOpen: false }, { inspectorOpen: true }, toggleInspector],
		["the transfer drawer open", { transferDrawerOpen: false }, { transferDrawerOpen: true }, toggleTransferDrawer],
		["the transfer drawer closed", { transferDrawerOpen: true }, { transferDrawerOpen: false }, toggleTransferDrawer],
	])("toggles %s", async (_target, initial, expected, toggle) => {
		const api = setup(initial);

		await toggle();

		expect(api.setLayout).toHaveBeenCalledExactlyOnceWith(layout({ ...initial, ...expected }));
		expect(getRendererLayout()).toEqual(layout({ ...initial, ...expected }));
	});

	it.each<[string, Partial<LayoutState>, unknown, () => Promise<unknown>, string]>([
		[
			"inspector",
			{},
			new Error("State store unavailable."),
			() => setInspectorOpen(false),
			"Inspector layout update failed: State store unavailable.",
		],
		[
			"diagnostics open",
			{},
			"Permission denied.",
			() => setDiagnosticsOpen(true),
			"Open diagnostics failed: Permission denied.",
		],
		[
			"diagnostics close",
			{ diagnosticsOpen: true },
			"Permission denied.",
			() => setDiagnosticsOpen(false),
			"Close diagnostics failed: Permission denied.",
		],
		[
			"transfer drawer",
			{},
			new Error("State store unavailable."),
			toggleTransferDrawer,
			"Transfer drawer layout update failed: State store unavailable.",
		],
	])("writes %s failure status without changing the layout", async (_action, initial, rejection, run, status) => {
		setup(
			initial,
			vi.fn<SetLayout>(async () => {
				throw rejection;
			}),
		);
		const { inspectorAction } = renderWorkspace();
		inspectorAction.focus();

		await run();

		expect(getRendererLayout()).toEqual(layout(initial));
		expect(getObjectPage().status).toBe(status);
		expect(inspectorAction).toHaveFocus();
	});

	it("resolves diagnostics updates to the failure status", async () => {
		setup(
			{},
			vi.fn<SetLayout>(async () => {
				throw new Error("State store unavailable.");
			}),
		);

		await expect(setDiagnosticsOpen(true)).resolves.toBe("Open diagnostics failed: State store unavailable.");
	});
});

function layout(overrides: Partial<LayoutState> = {}): LayoutState {
	return {
		diagnosticsOpen: false,
		inspectorOpen: true,
		transferDrawerOpen: false,
		...overrides,
	};
}

/** Starts a session whose persisted layout is `layout(initial)` and whose listing status is "Ready.". */
function setup(initial: Partial<LayoutState>, setLayout?: SetLayout): BuckyApi {
	const snapshot = makeSnapshot(makeState({}, layout(initial)));
	setRendererSnapshot(snapshot);
	setObjectPage((current) => ({ ...current, status: "Ready." }));
	return installMockApi(snapshot, setLayout ? { setLayout } : {});
}

/** Puts an inspector, a toolbar control and the object grid in the document, the grid behind the shared table ref. */
function renderWorkspace(): { inspectorAction: HTMLElement; objectGrid: HTMLElement; toolbarAction: HTMLElement } {
	const inspector = document.createElement("aside");
	inspector.className = "inspector";
	const inspectorAction = document.createElement("button");
	inspector.append(inspectorAction);
	const toolbarAction = document.createElement("button");
	const tableBoundary = document.createElement("div");
	const objectGrid = document.createElement("table");
	objectGrid.setAttribute("role", "grid");
	objectGrid.tabIndex = 0;
	tableBoundary.append(objectGrid);
	document.body.append(inspector, toolbarAction, tableBoundary);
	objectTableRef.current = tableBoundary;
	return { inspectorAction, objectGrid, toolbarAction };
}
