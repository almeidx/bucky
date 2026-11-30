/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import { refreshPrefix } from "../../app/prefixes/prefixListing.js";
import { getDialogState } from "../../state/dialogStore.js";
import { type ObjectPageState, setObjectPage } from "../../state/objectPageStore.js";
import { setRendererSnapshot } from "../../state/rendererSnapshotStore.js";
import { setThemeMode, themeModeStore } from "../../state/themeModeStore.js";
import { installMockApi } from "../../test/appTestRender.js";
import { TooltipProvider } from "../ui/tooltip.js";
import { connection, makeWorkspaceSnapshot, page, tab } from "../workspace/workspaceFlowTestFixtures.js";
import { WORKSPACE_TOOLBAR_COMPACT_MAX_WIDTH } from "./responsiveBreakpoints.js";
import { WorkspaceToolbar } from "./WorkspaceToolbar.js";
import { WorkspaceToolbarActionsMenu } from "./WorkspaceToolbarActionsMenu.js";
import { WorkspaceToolbarLoadStatus } from "./WorkspaceToolbarLoadStatus.js";
import type { WorkspaceToolbarModel, WorkspaceToolbarRefreshButtonModel } from "./workspaceToolbarModel.js";
import { WorkspaceToolbarNavigationControls } from "./WorkspaceToolbarNavigationControls.js";
import { WorkspaceToolbarViewControls } from "./WorkspaceToolbarViewControls.js";

const nativeGetBoundingClientRect = Element.prototype.getBoundingClientRect;
const nativeMatchMedia = window.matchMedia;
const NativeResizeObserver = globalThis.ResizeObserver;

let initialViewportWide = true;
let toolbarWidth = WORKSPACE_TOOLBAR_COMPACT_MAX_WIDTH + 40;
let resizeObservers: TestResizeObserver[] = [];

beforeEach(() => {
	initialViewportWide = true;
	toolbarWidth = WORKSPACE_TOOLBAR_COMPACT_MAX_WIDTH + 40;
	resizeObservers = [];
	Object.defineProperty(window, "matchMedia", {
		configurable: true,
		value: vi.fn<(query: string) => MediaQueryList>((query) => ({
			addEventListener: vi.fn<MediaQueryList["addEventListener"]>(),
			addListener: vi.fn<MediaQueryList["addListener"]>(),
			dispatchEvent: vi.fn<MediaQueryList["dispatchEvent"]>(() => true),
			matches: query === "(min-width: 1280px)" && initialViewportWide,
			media: query,
			onchange: null,
			removeEventListener: vi.fn<MediaQueryList["removeEventListener"]>(),
			removeListener: vi.fn<MediaQueryList["removeListener"]>(),
		})),
	});
	Object.defineProperty(Element.prototype, "getBoundingClientRect", {
		configurable: true,
		value(this: Element): DOMRect {
			if (this.getAttribute("role") === "toolbar") {
				return new DOMRect(0, 0, toolbarWidth, 64);
			}
			return nativeGetBoundingClientRect.call(this);
		},
	});
	Object.defineProperty(globalThis, "ResizeObserver", {
		configurable: true,
		value: TestResizeObserver,
	});
});

afterEach(() => {
	cleanup();
	setThemeMode("system");
	Object.defineProperty(Element.prototype, "getBoundingClientRect", {
		configurable: true,
		value: nativeGetBoundingClientRect,
	});
	Object.defineProperty(window, "matchMedia", {
		configurable: true,
		value: nativeMatchMedia,
	});
	Object.defineProperty(globalThis, "ResizeObserver", {
		configurable: true,
		value: NativeResizeObserver,
	});
});

describe("WorkspaceToolbar responsive focus", () => {
	it("uses the measured toolbar width before the first observer notification", () => {
		initialViewportWide = false;
		toolbarWidth = WORKSPACE_TOOLBAR_COMPACT_MAX_WIDTH + 40;

		renderToolbar();

		expect(screen.getByRole("toolbar", { name: "Object browser" })).toHaveAttribute("data-layout", "wide");
		expect(screen.getByRole("button", { name: "Refresh objects" })).toBeInTheDocument();
		expect(screen.getByRole("button", { name: "New Folder" })).toBeInTheDocument();
		expect(screen.getByRole("button", { name: "New Text File" })).toBeInTheDocument();
		expect(screen.queryByRole("button", { name: "More workspace actions" })).not.toBeInTheDocument();
	});

	it("hands direct-control focus to the compact menu anchor and back to a visible action", async () => {
		renderToolbar();
		const transferToggle = screen.getByRole("button", { name: "Show activity" });
		transferToggle.focus();

		resizeToolbar(WORKSPACE_TOOLBAR_COMPACT_MAX_WIDTH - 20);

		const compactTrigger = screen.getByRole("button", { name: "More workspace actions" });
		expect(screen.getByRole("toolbar", { name: "Object browser" })).toHaveAttribute("data-layout", "compact");
		expect(compactTrigger).toHaveFocus();
		expect(compactTrigger).toHaveAttribute("data-workspace-transfer-toggle");
		expect(screen.queryByRole("button", { name: "New Folder" })).not.toBeInTheDocument();
		expect(screen.queryByRole("button", { name: "New Text File" })).not.toBeInTheDocument();
		expect(screen.queryByRole("button", { name: "Show activity" })).not.toBeInTheDocument();

		resizeToolbar(WORKSPACE_TOOLBAR_COMPACT_MAX_WIDTH + 20);

		expect(screen.getByRole("toolbar", { name: "Object browser" })).toHaveAttribute("data-layout", "wide");
		expect(screen.getByRole("button", { name: "Refresh objects" })).toHaveFocus();
		expect(screen.queryByRole("button", { name: "More workspace actions" })).not.toBeInTheDocument();
	});

	it("restores a focused compact menu action to its matching wide control", async () => {
		toolbarWidth = WORKSPACE_TOOLBAR_COMPACT_MAX_WIDTH - 20;
		initialViewportWide = false;
		const user = userEvent.setup();
		renderToolbar();

		const compactTrigger = screen.getByRole("button", { name: "More workspace actions" });
		compactTrigger.focus();
		await user.keyboard("{ArrowDown}");
		const transfers = await screen.findByRole("menuitemcheckbox", { name: "Activity" });
		transfers.focus();
		expect(transfers).toHaveFocus();

		resizeToolbar(WORKSPACE_TOOLBAR_COMPACT_MAX_WIDTH + 20);

		await waitFor(() => expect(screen.getByRole("button", { name: "Show activity" })).toHaveFocus());
		expect(screen.queryByRole("menu")).not.toBeInTheDocument();
	});
});

describe("WorkspaceToolbarNavigationControls", () => {
	it("keeps disabled tooltip triggers focusable, inert, and grouped as direct buttons", async () => {
		const api = seedWorkspace();
		const user = userEvent.setup();

		renderNavigationControls();

		const group = screen.getByRole("group", { name: "Browser navigation" });
		const groupedButtons = within(group).getAllByRole("button");
		expect(groupedButtons).toHaveLength(3);
		for (const button of groupedButtons) {
			expect(button.parentElement).toBe(group);
			expect(button).toHaveAttribute("aria-disabled", "true");
			expect(button).not.toHaveAttribute("disabled");
			expect(button).toHaveAttribute("data-slot", "button");
			expect(button).toHaveClass("aria-disabled:opacity-50");
		}

		const back = screen.getByRole("button", { name: "Back" });
		await user.hover(back);
		expect(await screen.findByText("Back", { selector: '[data-slot="tooltip-content"]' })).toBeVisible();
		await user.unhover(back);
		await waitFor(() =>
			expect(screen.queryByText("Back", { selector: '[data-slot="tooltip-content"]' })).not.toBeInTheDocument(),
		);

		back.focus();
		expect(back).toHaveFocus();
		expect(await screen.findByText("Back", { selector: '[data-slot="tooltip-content"]' })).toBeVisible();

		await user.click(back);
		back.focus();
		await user.keyboard("{Enter} ");
		await user.click(screen.getByRole("button", { name: "Up" }));
		await user.click(screen.getByRole("button", { name: "Upload files or folders" }));
		await user.click(screen.getByRole("button", { name: "New Folder" }));
		await user.click(screen.getByRole("button", { name: "New Text File" }));
		expect(api.updateTab).not.toHaveBeenCalled();
		expect(api.chooseUploadPaths).not.toHaveBeenCalled();
		expect(getDialogState()).toEqual({ kind: "none" });
		expect(api.listPrefix).not.toHaveBeenCalled();

		await user.click(screen.getByRole("button", { name: "Refresh objects" }));
		expect(api.listPrefix).toHaveBeenCalledOnce();
	});
});

describe("WorkspaceToolbar refresh cancellation", () => {
	it("keeps the focused pending action operable as cancel", async () => {
		const api = seedWorkspace({
			listPrefix: vi.fn<BuckyApi["listPrefix"]>(() => new Promise(() => undefined)),
		});
		void refreshPrefix(tab);
		const user = userEvent.setup();
		renderNavigationControls({ refreshButton: refreshButton(true) });

		const refresh = screen.getByRole("button", { name: "Cancel refresh" });
		refresh.focus();
		expect(refresh).toHaveFocus();
		expect(await screen.findByText("Cancel refresh")).toBeVisible();
		await user.keyboard("{Enter}");

		expect(api.cancelListPrefixRequest).toHaveBeenCalledOnce();
		expect(api.listPrefix).toHaveBeenCalledOnce();
	});
});

describe("WorkspaceToolbarViewControls", () => {
	it("groups the independently controlled workspace view toggles", async () => {
		const api = seedWorkspace();
		const user = userEvent.setup();

		renderViewControls({ inspectorButton: toggleButton("Toggle inspector", true) });

		const group = screen.getByRole("group", { name: "Workspace views" });
		const inspector = screen.getByRole("button", { name: "Toggle inspector" });
		const transfers = screen.getByRole("button", { name: "Show activity" });
		const diagnostics = screen.getByRole("button", { name: "Open diagnostics" });
		expect(group).toContainElement(inspector);
		expect(group).toContainElement(transfers);
		expect(group).not.toContainElement(diagnostics);
		expect(inspector).toHaveAttribute("aria-pressed", "true");
		expect(transfers).toHaveAttribute("aria-pressed", "false");
		expect(transfers).toHaveAttribute("aria-controls", "workspace-activity");

		await user.click(inspector);
		expect(api.setLayout).toHaveBeenLastCalledWith(expect.objectContaining({ inspectorOpen: false }));
		await user.click(transfers);
		expect(api.setLayout).toHaveBeenLastCalledWith(expect.objectContaining({ transferDrawerOpen: true }));
		await user.click(diagnostics);
		expect(api.setLayout).toHaveBeenLastCalledWith(expect.objectContaining({ diagnosticsOpen: true }));
		expect(api.setLayout).toHaveBeenCalledTimes(3);
	});

	it("preserves each view control's disabled state", async () => {
		const api = seedWorkspace();
		const user = userEvent.setup();

		renderViewControls({
			inspectorButton: toggleButton("Toggle inspector", false, true),
		});

		const inspector = screen.getByRole("button", { name: "Toggle inspector" });
		const transfers = screen.getByRole("button", { name: "Show activity" });
		expect(inspector).toBeDisabled();
		expect(transfers).toBeEnabled();

		await user.click(inspector);
		await user.click(transfers);

		expect(api.setLayout).toHaveBeenCalledExactlyOnceWith(
			expect.objectContaining({ inspectorOpen: true, transferDrawerOpen: true }),
		);
	});
});

describe("WorkspaceToolbarLoadStatus", () => {
	it("renders the shadcn load action without changing its request reason", async () => {
		seedWorkspace();
		const user = userEvent.setup();

		render(
			<TooltipProvider>
				<WorkspaceToolbarLoadStatus filterText="" page={objectPage({ fullyLoaded: false, isTruncated: true })} />
			</TooltipProvider>,
		);

		const loadAll = screen.getByRole("button", { name: "Load all rows" });
		expect(loadAll).not.toHaveAttribute("title");

		await user.click(loadAll);

		expect(getDialogState()).toMatchObject({ kind: "load-all", reason: "manual" });
	});
});

describe("WorkspaceToolbarActionsMenu", () => {
	it("composes compact actions and panel toggles without duplicate controls", async () => {
		const api = seedWorkspace({
			chooseUploadPaths: vi.fn<BuckyApi["chooseUploadPaths"]>(() => new Promise(() => undefined)),
		});
		const user = userEvent.setup();

		renderActionsMenu({ inspectorButton: menuButton(true) });

		const trigger = screen.getByRole("button", { name: "More workspace actions" });
		expect(trigger).toHaveAttribute("data-workspace-activity-control");
		expect(trigger).toHaveAttribute("data-workspace-transfer-toggle");
		await openActionsMenu(user, trigger);

		expect(screen.getAllByText(/Workspace (actions|panels)/u)).toHaveLength(2);
		expect(screen.getByRole("menuitemcheckbox", { name: "Inspector" })).toHaveAttribute("aria-checked", "true");
		expect(screen.getByRole("menuitemcheckbox", { name: "Activity" })).toHaveAttribute("aria-checked", "false");
		expect(screen.getByRole("menuitem", { name: "Theme: System" })).toBeInTheDocument();

		await user.click(screen.getByRole("menuitemcheckbox", { name: "Activity" }));
		expect(api.setLayout).toHaveBeenLastCalledWith(expect.objectContaining({ transferDrawerOpen: true }));
		expect(screen.queryByRole("menu")).not.toBeInTheDocument();

		await openActionsMenu(user, trigger);
		await user.click(screen.getByRole("menuitem", { name: "Upload files or folders" }));
		expect(api.chooseUploadPaths).toHaveBeenCalledOnce();

		await openActionsMenu(user, trigger);
		await user.click(screen.getByRole("menuitem", { name: "New Folder" }));
		await waitFor(() => expect(getDialogState()).toMatchObject({ kind: "create-object", objectKind: "folder" }));

		await openActionsMenu(user, trigger);
		await user.click(screen.getByRole("menuitem", { name: "New Text File" }));
		await waitFor(() => expect(getDialogState()).toMatchObject({ kind: "create-object", objectKind: "text-file" }));

		await openActionsMenu(user, trigger);
		await user.click(screen.getByRole("menuitem", { name: "Diagnostics" }));
		expect(api.setLayout).toHaveBeenLastCalledWith(expect.objectContaining({ diagnosticsOpen: true }));

		await openActionsMenu(user, trigger);
		await user.click(screen.getByRole("menuitemcheckbox", { name: "Inspector" }));
		expect(api.setLayout).toHaveBeenLastCalledWith(expect.objectContaining({ inspectorOpen: false }));
		expect(api.setLayout).toHaveBeenCalledTimes(3);
	});

	it("preserves the upload action's disabled state", async () => {
		const user = userEvent.setup();

		renderActionsMenu({
			newFolderButton: menuItem("New Folder", true),
			newTextFileButton: menuItem("New Text File", true),
			uploadButton: menuItem("Upload files or folders", true),
		});

		const trigger = screen.getByRole("button", { name: "More workspace actions" });
		await openActionsMenu(user, trigger);

		expect(screen.getByRole("menuitem", { name: "Upload files or folders" })).toHaveAttribute("aria-disabled", "true");
		expect(screen.getByRole("menuitem", { name: "New Folder" })).toHaveAttribute("aria-disabled", "true");
		expect(screen.getByRole("menuitem", { name: "New Text File" })).toHaveAttribute("aria-disabled", "true");
	});

	it("shows the current compact theme and selects a concise submenu choice", async () => {
		const user = userEvent.setup();

		renderActionsMenu();

		const trigger = screen.getByRole("button", { name: "More workspace actions" });
		await openActionsMenu(user, trigger);
		const themeSubmenu = screen.getByRole("menuitem", { name: "Theme: System" });
		themeSubmenu.focus();
		await user.keyboard("{ArrowRight}");

		const systemItem = await screen.findByRole("menuitemradio", { name: "System" });
		expect(systemItem).toHaveAttribute("aria-checked", "true");
		expect(systemItem).toHaveAccessibleDescription("Match your operating system");
		expect(screen.getByText("Match your operating system")).toHaveClass("sr-only");
		await user.click(screen.getByRole("menuitemradio", { name: "Dark" }));

		expect(themeModeStore.state).toBe("dark");
		expect(screen.queryByRole("menu")).not.toBeInTheDocument();
		expect(trigger).toHaveFocus();
	});
});

function seedWorkspace(overrides: Partial<BuckyApi> = {}): BuckyApi {
	const snapshot = makeWorkspaceSnapshot({
		connection,
		layout: { inspectorOpen: true, transferDrawerOpen: false },
		tab,
	});
	setRendererSnapshot(snapshot);
	setObjectPage(page);
	// The mock api edits the snapshot it is given, so it gets its own copy.
	return installMockApi(structuredClone(snapshot), overrides);
}

function renderNavigationControls(model: Partial<WorkspaceToolbarModel> = {}): void {
	render(
		<TooltipProvider>
			<WorkspaceToolbarNavigationControls
				model={{
					backButton: disabledButton("Back"),
					forwardButton: disabledButton("Forward"),
					newFolderButton: disabledButton("New Folder"),
					newTextFileButton: disabledButton("New Text File"),
					refreshButton: refreshButton(false),
					upButton: disabledButton("Up"),
					uploadButton: disabledButton("Upload files or folders"),
					...model,
				}}
			/>
		</TooltipProvider>,
	);
}

function renderViewControls(model: Partial<WorkspaceToolbarModel> = {}): void {
	render(
		<TooltipProvider>
			<WorkspaceToolbarViewControls
				model={{
					diagnosticsButton: { ariaLabel: "Open diagnostics", disabled: false, tooltip: "Open diagnostics" },
					inspectorButton: toggleButton("Toggle inspector", false),
					transferButton: toggleButton("Show activity", false),
					...model,
				}}
			/>
		</TooltipProvider>,
	);
}

function renderActionsMenu(model: Partial<WorkspaceToolbarModel> = {}): void {
	render(
		<WorkspaceToolbarActionsMenu
			model={{
				inspectorButton: menuButton(false),
				newFolderButton: menuItem("New Folder"),
				newTextFileButton: menuItem("New Text File"),
				transferButton: menuButton(false),
				uploadButton: menuItem("Upload files or folders"),
				...model,
			}}
		/>,
	);
}

function renderToolbar(): void {
	seedWorkspace();
	render(
		<TooltipProvider>
			<WorkspaceToolbar />
		</TooltipProvider>,
	);
}

async function openActionsMenu(user: ReturnType<typeof userEvent.setup>, trigger: HTMLElement): Promise<void> {
	trigger.focus();
	await user.keyboard("{ArrowDown}");
}

function disabledButton(label: string) {
	return { ariaLabel: label, disabled: true, tooltip: label };
}

function refreshButton(busy: boolean): WorkspaceToolbarRefreshButtonModel {
	return {
		ariaLabel: busy ? "Cancel refresh" : "Refresh objects",
		busy,
		cancelable: busy,
		disabled: false,
		tooltip: busy ? "Cancel refresh" : "Refresh objects",
	};
}

function toggleButton(label: string, pressed: boolean, disabled = false) {
	return { ariaLabel: label, disabled, pressed, tooltip: label };
}

function menuButton(pressed: boolean, disabled = false) {
	return { ariaLabel: "Action", disabled, pressed, tooltip: "Action" };
}

function menuItem(label: string, disabled = false) {
	return { ariaLabel: label, disabled, tooltip: label };
}

function objectPage(patch: Partial<ObjectPageState> = {}): ObjectPageState {
	return {
		fullyLoaded: true,
		isTruncated: false,
		loading: false,
		rows: [
			{
				displayName: "item.txt",
				id: "object:item.txt",
				key: "item.txt",
				type: "object",
			},
		],
		status: "End of prefix.",
		...patch,
	};
}

function resizeToolbar(width: number): void {
	toolbarWidth = width;
	act(() => {
		for (const observer of resizeObservers) {
			observer.resizeToolbar(width);
		}
	});
}

class TestResizeObserver implements ResizeObserver {
	readonly #callback: ResizeObserverCallback;
	readonly #targets = new Set<Element>();

	constructor(callback: ResizeObserverCallback) {
		this.#callback = callback;
		resizeObservers.push(this);
	}

	disconnect(): void {
		this.#targets.clear();
	}

	observe(target: Element): void {
		this.#targets.add(target);
	}

	unobserve(target: Element): void {
		this.#targets.delete(target);
	}

	resizeToolbar(width: number): void {
		const toolbar = [...this.#targets].find((target) => target.getAttribute("role") === "toolbar");
		if (!toolbar) {
			return;
		}
		this.#callback([resizeObserverEntry(toolbar, width)], this);
	}
}

function resizeObserverEntry(target: Element, width: number): ResizeObserverEntry {
	return {
		borderBoxSize: [],
		contentBoxSize: [],
		contentRect: new DOMRect(0, 0, width, 64),
		devicePixelContentBoxSize: [],
		target,
	};
}
