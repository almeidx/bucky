import { isCommandPaletteOpen, useCommandPaletteOpen } from "../state/commandPaletteStore.js";
import {
	isBucketContextMenuOpen,
	isContextMenuOpen,
	useBucketContextMenuOpen,
	useContextMenuOpen,
} from "../state/contextMenuStore.js";
import { isDialogOpen, useDialogState } from "../state/dialogStore.js";
import { isObjectPreviewOpen, useObjectPreviewOpen } from "../state/objectDetailsStore.js";
import { getRendererLayout, useRendererDiagnosticsOpen } from "../state/rendererSnapshotStore.js";
import { isPreviewRequestOpen, usePreviewRequest } from "../state/requestLifecycleStore.js";

// The surfaces that take over the keyboard while they are open: app commands
// from shortcuts and the native menu are suppressed until they close.
export interface AppTransientSurfaceState {
	bucketContextMenuOpen: boolean;
	contextMenuOpen: boolean;
	diagnosticsOpen: boolean;
	dialogOpen: boolean;
	paletteOpen: boolean;
	previewOverlayOpen: boolean;
}

const OPEN_TRANSIENT_SURFACE_SELECTOR = [
	'[data-slot="alert-dialog-content"][data-open]',
	'[data-slot="context-menu-content"][data-open]',
	'[data-slot="dialog-content"][data-open]',
	'[data-slot="dropdown-menu-content"][data-open]',
	'[data-slot="sheet-content"][data-open]',
].join(",");

export function isAppTransientSurfaceOpen({
	bucketContextMenuOpen,
	contextMenuOpen,
	diagnosticsOpen,
	dialogOpen,
	paletteOpen,
	previewOverlayOpen,
}: AppTransientSurfaceState): boolean {
	return bucketContextMenuOpen || contextMenuOpen || diagnosticsOpen || dialogOpen || paletteOpen || previewOverlayOpen;
}

export function hasOpenAppTransientSurfaceElement(root: ParentNode | null): boolean {
	return Boolean(root?.querySelector(OPEN_TRANSIENT_SURFACE_SELECTOR));
}

/** The store-tracked surfaces, subscribed: the caller re-renders when one opens or closes. */
export function useAppTransientSurfaceState(): AppTransientSurfaceState {
	const bucketContextMenuOpen = useBucketContextMenuOpen();
	const contextMenuOpen = useContextMenuOpen();
	const diagnosticsOpen = useRendererDiagnosticsOpen();
	const dialogOpen = useDialogState().kind !== "none";
	const paletteOpen = useCommandPaletteOpen();
	const previewOpen = useObjectPreviewOpen();
	const previewRequest = usePreviewRequest();
	return {
		bucketContextMenuOpen,
		contextMenuOpen,
		diagnosticsOpen,
		dialogOpen,
		paletteOpen,
		previewOverlayOpen: Boolean(previewOpen || previewRequest),
	};
}

/** Whether any transient surface is open right now, in the stores or in the document. */
export function isAnyAppTransientSurfaceOpen(): boolean {
	return (
		isAppTransientSurfaceOpen({
			bucketContextMenuOpen: isBucketContextMenuOpen(),
			contextMenuOpen: isContextMenuOpen(),
			diagnosticsOpen: Boolean(getRendererLayout()?.diagnosticsOpen),
			dialogOpen: isDialogOpen(),
			paletteOpen: isCommandPaletteOpen(),
			previewOverlayOpen: isObjectPreviewOpen() || isPreviewRequestOpen(),
		}) || hasOpenAppTransientSurfaceElement(typeof document === "undefined" ? null : document)
	);
}
