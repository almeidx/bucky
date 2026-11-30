import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import type {
	AppState,
	BrowseTabState,
	ConnectionMetadata,
	NativeMenuCommand,
	NativeMenuState,
} from "../../../shared/types.js";
import { buckyApi } from "../app/buckyApi.js";
import { openConnectionEditor, openNewConnectionDialog } from "../app/connections/connectionEditor.js";
import { loadImportCandidates } from "../app/connections/connectionImport.js";
import { focusPathInput } from "../app/focusTargets.js";
import { refreshPrefix } from "../app/prefixes/prefixListing.js";
import { navigateHistory, navigateUp } from "../components/browser/navigation/browserNavigation.js";
import { requestDelete } from "../components/browser/object-actions/delete/objectDelete.js";
import { selectAllLoaded } from "../components/browser/selection/objectSelection.js";
import { closeActiveTab, openNewTab } from "../components/chrome/tabLifecycle.js";
import { setDiagnosticsOpen, toggleInspector, toggleTransferDrawer } from "../components/chrome/workspaceLayout.js";
import { openRenameDialog } from "../components/dialogs/objectRename.js";
import { requestDownload } from "../components/transfers/downloadActions.js";
import { requestUpload } from "../components/transfers/uploadActions.js";
import { isEditableTarget, isObjectContextKeyboardFocus } from "../shortcuts/appKeyboardShortcutPlan.js";
import {
	hasOpenAppTransientSurfaceElement,
	isAnyAppTransientSurfaceOpen,
	isAppTransientSurfaceOpen,
	useAppTransientSurfaceState,
} from "../shortcuts/appTransientSurfaces.js";
import { openCommandPalette } from "../state/commandPaletteStore.js";
import { useObjectPageRows } from "../state/objectPageStore.js";
import { useActiveObjectSelection } from "../state/objectSelectionStoreSelectors.js";
import {
	getRendererActiveConnection,
	getRendererActiveTab,
	getRendererLayout,
	isRendererImportAvailable,
	useRendererActiveConnection,
	useRendererImportAvailable,
	useRendererLayout,
	useRendererSnapshot,
} from "../state/rendererSnapshotStore.js";
import { useDownloadAttempt } from "../state/requestLifecycleStore.js";
import { copySelection } from "./clipboard.js";

export interface NativeMenuStateContext {
	activeConnection?: ConnectionMetadata;
	activeTab?: BrowseTabState;
	downloadPending: boolean;
	importAvailable: boolean;
	layout?: AppState["layout"];
	loadedRowCount: number;
	ready: boolean;
	selectedRowCount: number;
	transientSurfaceOpen: boolean;
}

/** The facts the main process enables and labels native menu items from. */
export function buildNativeMenuState(
	context: NativeMenuStateContext,
	activeElement: Element | null,
	root: ParentNode | null,
): NativeMenuState {
	const { activeTab, layout } = context;
	return {
		ready: context.ready,
		activeConnection: Boolean(context.activeConnection),
		activeTab: Boolean(activeTab),
		bucketOpen: Boolean(activeTab?.connectionId && activeTab.bucket),
		importAvailable: context.importAvailable,
		loadedRowCount: context.loadedRowCount,
		selectedRowCount: context.selectedRowCount,
		objectContextFocused: isObjectContextKeyboardFocus(activeElement) && !isEditableTarget(activeElement),
		transientSurfaceOpen: context.transientSurfaceOpen || hasOpenAppTransientSurfaceElement(root),
		canGoBack: Boolean(activeTab?.historyBack?.length),
		canGoForward: Boolean(activeTab?.historyForward?.length),
		canGoUp: Boolean(activeTab?.bucket && activeTab.prefix),
		inspectorOpen: Boolean(layout?.inspectorOpen),
		transferDrawerOpen: Boolean(layout?.transferDrawerOpen),
		diagnosticsOpen: Boolean(layout?.diagnosticsOpen),
		downloadPending: context.downloadPending,
	};
}

/**
 * Pushes the native menu state to the main process after every render and
 * focus change that alters it. The caller re-renders whenever an input changes,
 * so it belongs in a component that renders nothing else.
 */
export function useNativeMenuState(): void {
	const { activeTab, selectedRows } = useActiveObjectSelection();
	const context: NativeMenuStateContext = {
		activeConnection: useRendererActiveConnection(),
		activeTab,
		downloadPending: Boolean(useDownloadAttempt()),
		importAvailable: useRendererImportAvailable(),
		layout: useRendererLayout(),
		loadedRowCount: useObjectPageRows().length,
		ready: Boolean(useRendererSnapshot()),
		selectedRowCount: selectedRows.length,
		transientSurfaceOpen: isAppTransientSurfaceOpen(useAppTransientSurfaceState()),
	};
	const contextRef = useRef(context);
	const lastStateKeyRef = useRef("");
	useLayoutEffect(() => {
		contextRef.current = context;
	});

	const syncState = useCallback((): void => {
		const root = typeof document === "undefined" ? null : document;
		const state = buildNativeMenuState(contextRef.current, root?.activeElement ?? null, root);
		const stateKey = JSON.stringify(state);
		if (lastStateKeyRef.current !== stateKey) {
			lastStateKeyRef.current = stateKey;
			buckyApi().setNativeMenuState(state);
		}
	}, []);

	useEffect(syncState);

	useEffect(() => {
		if (typeof document === "undefined") {
			return;
		}
		let mounted = true;
		const syncAfterFocusChange = (): void => {
			queueMicrotask(() => {
				if (mounted) {
					syncState();
				}
			});
		};
		document.addEventListener("focusin", syncAfterFocusChange);
		document.addEventListener("focusout", syncAfterFocusChange);
		return () => {
			mounted = false;
			document.removeEventListener("focusin", syncAfterFocusChange);
			document.removeEventListener("focusout", syncAfterFocusChange);
		};
	}, [syncState]);
}

/** Runs native menu commands as the main process sends them, for as long as the caller is mounted. */
export function useNativeMenuCommands(): void {
	useEffect(() => buckyApi().onNativeMenuCommand((command) => void runNativeMenuCommand(command)), []);
}

export async function runNativeMenuCommand(command: NativeMenuCommand): Promise<void> {
	if (isAnyAppTransientSurfaceOpen()) {
		return;
	}
	const activeConnection = getRendererActiveConnection();
	const activeTab = getRendererActiveTab();
	const layout = getRendererLayout();

	if (command === "command-palette") {
		openCommandPalette();
	} else if (command === "new-connection") {
		openNewConnectionDialog();
	} else if (command === "edit-connection" && activeConnection) {
		openConnectionEditor(activeConnection);
	} else if (command === "import-connections" && isRendererImportAvailable()) {
		await loadImportCandidates();
	} else if (command === "new-tab") {
		await openNewTab();
	} else if (command === "close-tab") {
		await closeActiveTab();
	} else if (command === "download") {
		await requestDownload();
	} else if (command === "upload") {
		await requestUpload();
	} else if (command === "copy-key") {
		await copySelection("key");
	} else if (command === "copy-uri") {
		if (activeTab?.bucket) {
			await copySelection("uri");
		}
	} else if (command === "rename-selection") {
		openRenameDialog(undefined, undefined, "move", "single-object");
	} else if (command === "delete-selection") {
		await requestDelete();
	} else if (command === "select-all") {
		await selectAllLoaded();
	} else if (command === "toggle-inspector") {
		await toggleInspector();
	} else if (command === "toggle-transfers") {
		await toggleTransferDrawer();
	} else if (command === "toggle-diagnostics" && layout) {
		await setDiagnosticsOpen(!layout.diagnosticsOpen);
	} else if (command === "back") {
		await navigateHistory("back");
	} else if (command === "forward") {
		await navigateHistory("forward");
	} else if (command === "up") {
		await navigateUp();
	} else if (command === "focus-path") {
		focusPathInput();
	} else if (command === "refresh" && activeTab) {
		await refreshPrefix(activeTab);
	}
}
