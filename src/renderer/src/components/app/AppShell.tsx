import { useCallback, useLayoutEffect, useRef, useState, type ReactElement } from "react";
import { closeContextMenus, isBucketContextMenuOpen } from "../../state/contextMenuStore.js";
import { setOverlayNavigationOpen, useOverlayNavigationOpen } from "../../state/overlayNavigationStore.js";
import { useRendererFirstRun } from "../../state/rendererSnapshotStore.js";
import { APP_SIDEBAR_OVERLAY_MAX_WIDTH } from "../chrome/responsiveBreakpoints.js";
import { Sidebar } from "../chrome/Sidebar.js";
import { CommandPalette } from "../command/CommandPalette.js";
import { DiagnosticsPanel } from "../diagnostics/DiagnosticsPanel.js";
import { DialogRenderer } from "../dialogs/DialogRenderer.js";
import { AppContextMenuLayer } from "../menus/AppContextMenuLayer.js";
import { PreviewOverlay } from "../preview/PreviewOverlay.js";
import { handleUploadDragLeave, handleUploadDragOver, handleUploadDrop } from "../transfers/uploadActions.js";
import { UploadDropHint } from "../transfers/UploadDropHint.js";
import { SidebarInset, SidebarProvider } from "../ui/sidebar.js";
import { FirstRunWorkspace } from "../workspace/FirstRunWorkspace.js";
import { Workspace } from "../workspace/Workspace.js";

export function AppShell(): ReactElement {
	const sidebarLayout = useResponsiveAppSidebar();

	return (
		<AppContextMenuLayer>
			<SidebarProvider
				className="app-shell"
				open={sidebarLayout.open}
				onOpenChange={sidebarLayout.onOpenChange}
				onDragLeave={handleUploadDragLeave}
				onDragOver={handleUploadDragOver}
				onDrop={handleUploadDrop}
			>
				<UploadDropHint />
				<Sidebar overlay={sidebarLayout.overlay} />
				<SidebarInset className="min-h-0 min-w-0">
					<AppWorkspace />
				</SidebarInset>
				<DiagnosticsPanel />
				<CommandPalette />
				<PreviewOverlay />
				<DialogRenderer />
			</SidebarProvider>
		</AppContextMenuLayer>
	);
}

// Kept apart from `AppShell` so that entering or leaving first run re-renders
// the workspace area alone.
function AppWorkspace(): ReactElement {
	const firstRun = useRendererFirstRun();

	return firstRun ? <FirstRunWorkspace /> : <Workspace />;
}

export const APP_SIDEBAR_OVERLAY_QUERY = `(max-width: ${APP_SIDEBAR_OVERLAY_MAX_WIDTH}px)`;

const SIDEBAR_SURFACE_SELECTOR = "[data-workspace-sidebar-surface]";
const SIDEBAR_TRIGGER_SELECTOR = "[data-slot='sidebar-trigger']";

interface ResponsiveAppSidebarLayout {
	open: boolean;
	overlay: boolean;
	onOpenChange: (open: boolean) => void;
}

/**
 * The sidebar is docked in a wide window and an overlay sheet in a narrow one.
 * Each layout keeps its own open state: the docked preference survives a visit
 * to the overlay layout, and the overlay always starts closed. Swapping layouts
 * closes any open context menu, whose anchor the swap removes, and hands focus
 * that was in the sidebar to the sidebar trigger.
 */
export function useResponsiveAppSidebar(): ResponsiveAppSidebarLayout {
	const [overlay, setOverlay] = useState(matchesSidebarOverlay);
	const [dockedOpen, setDockedOpen] = useState(true);
	const overlayOpen = useOverlayNavigationOpen();
	const overlayRef = useRef(overlay);
	const focusTriggerAfterTransitionRef = useRef(false);

	useLayoutEffect(() => {
		if (typeof window.matchMedia !== "function") {
			return;
		}

		const mediaQuery = window.matchMedia(APP_SIDEBAR_OVERLAY_QUERY);
		const update = (nextOverlay: boolean): void => {
			if (nextOverlay === overlayRef.current) {
				return;
			}

			const activeElement = document.activeElement;
			focusTriggerAfterTransitionRef.current =
				isBucketContextMenuOpen() ||
				(activeElement instanceof HTMLElement && activeElement.closest(SIDEBAR_SURFACE_SELECTOR) !== null);
			closeContextMenus();
			overlayRef.current = nextOverlay;
			if (!nextOverlay) {
				setOverlayNavigationOpen(false);
			}
			setOverlay(nextOverlay);
		};
		const onChange = (event: MediaQueryListEvent): void => update(event.matches);

		update(mediaQuery.matches);
		mediaQuery.addEventListener("change", onChange);
		return () => mediaQuery.removeEventListener("change", onChange);
	}, []);

	useLayoutEffect(() => {
		if (!focusTriggerAfterTransitionRef.current) {
			return;
		}
		focusTriggerAfterTransitionRef.current = false;
		document.querySelector<HTMLElement>(SIDEBAR_TRIGGER_SELECTOR)?.focus();
	}, [overlay]);

	const onOpenChange = useCallback(
		(open: boolean): void => {
			if (overlay) {
				setOverlayNavigationOpen(open);
			} else {
				setDockedOpen(open);
			}
		},
		[overlay],
	);

	return {
		open: overlay ? overlayOpen : dockedOpen,
		overlay,
		onOpenChange,
	};
}

function matchesSidebarOverlay(): boolean {
	if (typeof window === "undefined") {
		return false;
	}
	if (typeof window.matchMedia === "function") {
		return window.matchMedia(APP_SIDEBAR_OVERLAY_QUERY).matches;
	}
	return window.innerWidth <= APP_SIDEBAR_OVERLAY_MAX_WIDTH;
}
