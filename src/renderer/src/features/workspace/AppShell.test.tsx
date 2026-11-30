/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SidebarProvider, SidebarTrigger } from "../../components/ui/sidebar.js";
import { TooltipProvider } from "../../components/ui/tooltip.js";
import {
	contextMenuStore,
	showBucketContextMenu,
	showContextMenu,
	showWorkspaceContextMenu,
} from "../../state/contextMenuStore.js";
import { bucketMenu, objectMenu, openMenuWorkspace } from "../../state/contextMenuTestFixtures.js";
import { setObjectPage } from "../../state/objectPageStore.js";
import { setRendererSnapshot } from "../../state/rendererSnapshotStore.js";
import { makeSnapshot, makeState } from "../../test/appTestFixtures.js";
import { installMockApi } from "../../test/appTestRender.js";
import { openBucketFromAuxClick, openBucketInNewTab } from "../sidebar/sidebarNavigation.js";
import { APP_SIDEBAR_OVERLAY_QUERY, AppShell, useResponsiveAppSidebar } from "./AppShell.js";

const nativeMatchMedia = window.matchMedia;
let mediaMatches = false;
let mediaListeners = new Set<(event: MediaQueryListEvent) => void>();

beforeEach(() => {
	mediaMatches = false;
	mediaListeners = new Set();
	Object.defineProperty(window, "matchMedia", {
		configurable: true,
		value: vi.fn<(query: string) => MediaQueryList>((query) => mediaQueryList(query)),
	});
});

afterEach(() => {
	cleanup();
	Object.defineProperty(window, "matchMedia", {
		configurable: true,
		value: nativeMatchMedia,
	});
});

describe("responsive app sidebar", () => {
	it("starts closed as an overlay at supported narrow widths", async () => {
		mediaMatches = true;
		const user = userEvent.setup();

		render(<ResponsiveSidebarHarness />);

		expect(screen.getByTestId("sidebar-layout")).toHaveTextContent("overlay:closed");
		expect(window.matchMedia).toHaveBeenCalledWith(APP_SIDEBAR_OVERLAY_QUERY);

		await user.click(screen.getByRole("button", { name: "Toggle Sidebar" }));

		expect(screen.getByTestId("sidebar-layout")).toHaveTextContent("overlay:open");
	});

	it("hands sidebar focus to the persistent trigger and preserves docked preference", async () => {
		const user = userEvent.setup();
		render(<ResponsiveSidebarHarness />);
		const trigger = screen.getByRole("button", { name: "Toggle Sidebar" });

		screen.getByRole("button", { name: "Docked navigation target" }).focus();
		resizeSidebar(true);

		expect(screen.getByTestId("sidebar-layout")).toHaveTextContent("overlay:closed");
		expect(trigger).toHaveFocus();

		await user.click(trigger);
		screen.getByRole("button", { name: "Overlay navigation target" }).focus();
		resizeSidebar(false);

		expect(screen.getByTestId("sidebar-layout")).toHaveTextContent("docked:open");
		expect(trigger).toHaveFocus();

		await user.click(trigger);
		expect(screen.getByTestId("sidebar-layout")).toHaveTextContent("docked:closed");
		resizeSidebar(true);
		resizeSidebar(false);
		expect(screen.getByTestId("sidebar-layout")).toHaveTextContent("docked:closed");
	});

	it("closes target-owned bucket menus before swapping sidebar surfaces", () => {
		render(<ResponsiveSidebarHarness />);
		const trigger = screen.getByRole("button", { name: "Toggle Sidebar" });
		act(() => {
			showBucketContextMenu({ ...bucketMenu(), triggerId: "example-backups" });
		});

		resizeSidebar(true);

		expect(contextMenuStore.state.bucketContextMenu).toBeUndefined();
		expect(screen.getByTestId("sidebar-layout")).toHaveTextContent("overlay:closed");
		expect(trigger).toHaveFocus();
	});

	it.each([
		["selection", (): void => showContextMenu(objectMenu())],
		["empty file list", (): void => showWorkspaceContextMenu({ x: 120, y: 80, source: objectMenu().source })],
	])("closes an open %s menu when navigation changes responsive surfaces", (_label, showMenu) => {
		render(<ResponsiveSidebarHarness />);
		act(showMenu);

		resizeSidebar(true);

		expect(screen.getByTestId("sidebar-layout")).toHaveTextContent("overlay:closed");
		expect(contextMenuStore.state).toEqual({});
	});

	it("dismisses only overlay navigation when a bucket opens in a new tab", async () => {
		mediaMatches = true;
		const api = openMenuWorkspace();
		const user = userEvent.setup();
		render(<ResponsiveSidebarHarness />);

		await user.click(screen.getByRole("button", { name: "Toggle Sidebar" }));
		expect(screen.getByTestId("sidebar-layout")).toHaveTextContent("overlay:open");

		await act(() => openBucketInNewTab("logs"));

		expect(api.updateTab).toHaveBeenCalledWith(expect.objectContaining({ bucket: "logs", prefix: "" }));
		expect(screen.getByTestId("sidebar-layout")).toHaveTextContent("overlay:closed");

		await user.click(screen.getByRole("button", { name: "Toggle Sidebar" }));
		act(() => auxClickBucket(2));

		expect(screen.getByTestId("sidebar-layout")).toHaveTextContent("overlay:open");
		expect(api.updateTab).not.toHaveBeenCalledWith(expect.objectContaining({ bucket: "archive" }));

		await act(async () => auxClickBucket(1));

		expect(screen.getByTestId("sidebar-layout")).toHaveTextContent("overlay:closed");
		expect(api.updateTab).toHaveBeenCalledWith(expect.objectContaining({ bucket: "archive", prefix: "" }));
	});

	it("keeps docked navigation open when a bucket opens in a new tab", async () => {
		const api = openMenuWorkspace();
		render(<ResponsiveSidebarHarness />);

		expect(screen.getByTestId("sidebar-layout")).toHaveTextContent("docked:open");

		await act(() => openBucketInNewTab("logs"));
		await act(async () => auxClickBucket(1));

		expect(api.updateTab).toHaveBeenCalledWith(expect.objectContaining({ bucket: "logs", prefix: "" }));
		expect(api.updateTab).toHaveBeenCalledWith(expect.objectContaining({ bucket: "archive", prefix: "" }));
		expect(screen.getByTestId("sidebar-layout")).toHaveTextContent("docked:open");
	});
});

describe("AppShell", () => {
	it("renders the workspace for a snapshot with a connection", () => {
		renderShell(makeSnapshot(makeState()));

		expect(screen.getByRole("toolbar", { name: "Object browser" })).toBeInTheDocument();
		expect(screen.queryByRole("heading", { name: "Connect your first storage account" })).not.toBeInTheDocument();
	});

	it("renders the first-run workspace once a snapshot without connections or a bound tab is loaded", () => {
		const snapshot = makeSnapshot(makeState({ bucket: undefined, connectionId: undefined }));
		snapshot.config.connections = [];
		setObjectPage((current) => ({ ...current, status: "Import failed." }));

		renderShell(snapshot);

		expect(screen.getByRole("heading", { name: "Connect your first storage account" })).toBeInTheDocument();
		expect(screen.getByText("Import failed.")).toBeInTheDocument();
		expect(screen.getByRole("button", { name: "Import connections" })).toBeEnabled();
		expect(screen.queryByRole("toolbar", { name: "Object browser" })).not.toBeInTheDocument();
	});

	it("keeps a bound workspace while stale cleanup settles after connections disappear", () => {
		const snapshot = makeSnapshot(makeState());
		snapshot.config.connections = [];

		renderShell(snapshot);

		expect(screen.getByRole("toolbar", { name: "Object browser" })).toBeInTheDocument();
		expect(screen.queryByRole("heading", { name: "Connect your first storage account" })).not.toBeInTheDocument();
	});
});

function renderShell(snapshot: ReturnType<typeof makeSnapshot>): void {
	installMockApi(structuredClone(snapshot));
	setRendererSnapshot(snapshot);
	render(
		<TooltipProvider>
			<AppShell />
		</TooltipProvider>,
	);
}

function auxClickBucket(button: number): void {
	openBucketFromAuxClick("archive", new MouseEvent("auxclick", { bubbles: true, cancelable: true, button }) as never);
}

function ResponsiveSidebarHarness() {
	const layout = useResponsiveAppSidebar();
	const mode = layout.overlay ? "overlay" : "docked";

	return (
		<SidebarProvider open={layout.open} onOpenChange={layout.onOpenChange}>
			<span data-testid="sidebar-layout">
				{mode}:{layout.open ? "open" : "closed"}
			</span>
			<SidebarTrigger />
			<div data-workspace-sidebar-surface={mode} key={mode}>
				<button type="button">{layout.overlay ? "Overlay" : "Docked"} navigation target</button>
			</div>
		</SidebarProvider>
	);
}

function resizeSidebar(overlay: boolean): void {
	mediaMatches = overlay;
	act(() => {
		const event = { matches: overlay } as MediaQueryListEvent;
		for (const listener of mediaListeners) {
			listener(event);
		}
	});
}

function mediaQueryList(query: string): MediaQueryList {
	return {
		addEventListener: ((_type: string, listener: EventListenerOrEventListenerObject) => {
			mediaListeners.add(listener as (event: MediaQueryListEvent) => void);
		}) as MediaQueryList["addEventListener"],
		addListener: vi.fn<MediaQueryList["addListener"]>(),
		dispatchEvent: vi.fn<MediaQueryList["dispatchEvent"]>(() => true),
		get matches() {
			return mediaMatches;
		},
		media: query,
		onchange: null,
		removeEventListener: ((_type: string, listener: EventListenerOrEventListenerObject) => {
			mediaListeners.delete(listener as (event: MediaQueryListEvent) => void);
		}) as MediaQueryList["removeEventListener"],
		removeListener: vi.fn<MediaQueryList["removeListener"]>(),
	};
}
