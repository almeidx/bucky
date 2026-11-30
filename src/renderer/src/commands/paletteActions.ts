import { getProviderTemplate } from "../../../shared/providerTemplates.js";
import type {
	BrowseTabState,
	BucketSummary,
	ConnectionId,
	ObjectRow,
	RendererConnectionMetadata,
	RendererSnapshot,
} from "../../../shared/types.js";
import { refreshBuckets } from "../app/buckets/bucketList.js";
import { openManualBucketDialog } from "../app/buckets/manualBucket.js";
import {
	openConnectionEditor,
	openNewConnectionDialog,
	testConnectionFromEditor,
} from "../app/connections/connectionEditor.js";
import { loadImportCandidates } from "../app/connections/connectionImport.js";
import { jumpPath } from "../app/direct-jump/directJump.js";
import { focusPathInput } from "../app/focusTargets.js";
import { calculateFolderSize } from "../app/objects/folderSize.js";
import { refreshPrefix } from "../app/prefixes/prefixListing.js";
import { openMetadataDialog, openPresignDialog, openTagsDialog } from "../components/browser/details/objectDetails.js";
import { requestDelete } from "../components/browser/object-actions/delete/objectDelete.js";
import { previewObject } from "../components/browser/preview/objectPreview.js";
import { selectAllLoaded } from "../components/browser/selection/objectSelection.js";
import { chooseBucket, selectConnection } from "../components/chrome/sidebarNavigation.js";
import { closeActiveTab, openNewTab } from "../components/chrome/tabLifecycle.js";
import { setDiagnosticsOpen, toggleInspector, toggleTransferDrawer } from "../components/chrome/workspaceLayout.js";
import { openRenameDialog } from "../components/dialogs/objectRename.js";
import { requestDownload } from "../components/transfers/downloadActions.js";
import { requestUpload } from "../components/transfers/uploadActions.js";
import { completeCommandPaletteAction } from "../state/commandPaletteStore.js";
import { dialogSourceFromTab } from "../state/dialogSourceFactories.js";
import { getActiveObjectSelection } from "../state/objectSelectionStoreSelectors.js";
import { getRendererActiveConnection, isRendererImportAvailable } from "../state/rendererSnapshotStore.js";
import type { FolderSizePrefixRequestState } from "../state/requestLifecycleStore.js";
import { setThemeMode } from "../state/themeModeStore.js";
import { copySelection } from "./clipboard.js";
import { paletteActionMatchesQuery, paletteActionThemeMode } from "./paletteActionPresentation.js";
import { buildSelectionActionAvailability } from "./selectionActionAvailability.js";

export interface PaletteAction {
	current?: boolean;
	disabled?: boolean;
	disabledReason?: string;
	keywords?: readonly string[];
	value: string;
	label: string;
	metadata?: string;
	pending?: boolean;
}

export function buildPaletteActions(input: {
	buckets: BucketSummary[];
	downloadPending?: boolean;
	folderSizePrefixRequests?: readonly FolderSizePrefixRequestState[];
	includeJumpAction: boolean;
	importAvailable: boolean;
	query: string;
	openingBucket?: string;
	selectedRows: ObjectRow[];
	snapshot: RendererSnapshot;
	switchingConnectionId?: ConnectionId;
	tab?: BrowseTabState;
}): PaletteAction[] {
	const query = input.query.trim();
	const actions = [
		...buildStaticPaletteActions({
			importAvailable: input.importAvailable,
			snapshot: input.snapshot,
			tab: input.tab,
		}),
		...buildSelectionPaletteActions(input.selectedRows, {
			downloadPending: input.downloadPending,
			prefixRequests: input.folderSizePrefixRequests,
			tab: input.tab,
		}),
		...buildConnectionPaletteActions(
			input.snapshot.config.connections,
			input.tab?.connectionId,
			input.switchingConnectionId,
		),
		...buildBucketPaletteActions(input.buckets, input.tab?.bucket, input.openingBucket),
	];
	return withJumpPaletteAction(filterPaletteActions(actions, query), {
		includeJumpAction: input.includeJumpAction,
		query,
		tab: input.tab,
	});
}

function filterPaletteActions(actions: PaletteAction[], query: string): PaletteAction[] {
	return actions.filter((action) => paletteActionMatchesQuery(action, query));
}

function buildSelectionPaletteActions(
	selectedRows: readonly ObjectRow[],
	input: {
		downloadPending?: boolean;
		prefixRequests?: readonly FolderSizePrefixRequestState[];
		tab?: BrowseTabState;
	} = {},
): PaletteAction[] {
	if (selectedRows.length === 0) {
		return [];
	}
	const availability = buildSelectionActionAvailability({
		bucket: input.tab?.bucket,
		prefixRequests: input.prefixRequests,
		rows: selectedRows,
		source: dialogSourceFromTab(input.tab),
	});
	return [
		{
			value: "download",
			label: "Download Selection",
			...(input.downloadPending ? { disabledReason: "Preparing download.", pending: true } : {}),
		},
		{
			value: "download-options",
			label: "Download Options",
			...(input.downloadPending ? { disabled: true } : {}),
		},
		{ value: "copy-key", label: availability.copyKeys.label },
		{
			value: "copy-uri",
			label: availability.copyUris.label,
			disabledReason: availability.copyUris.disabledReason,
		},
		...(availability.folderSize
			? [
					{
						value: "calculate-folder-size",
						label: availability.folderSize.label,
						...(availability.folderSize.disabledReason
							? { disabledReason: availability.folderSize.disabledReason }
							: {}),
						...(availability.folderSize.pending ? { pending: true } : {}),
					},
				]
			: []),
		{ value: "copy-selection", label: "Copy selection" },
		{ value: "delete-selection", label: "Delete Selection" },
		{ value: "rename-selection", label: "Move selection" },
		...singleObjectPaletteActions(selectedRows),
	];
}

function singleObjectPaletteActions(selectedRows: readonly ObjectRow[]): PaletteAction[] {
	return selectedRows.length === 1 && selectedRows[0]?.type !== "prefix"
		? [
				{ value: "preview-object", label: "Preview Object" },
				{ value: "edit-tags", label: "Edit Tags" },
				{ value: "edit-metadata", label: "Rewrite metadata" },
				{ value: "copy-public-url", label: "Copy public URL" },
				{ value: "presign-object", label: "Create Presigned URL" },
			]
		: [];
}

function buildStaticPaletteActions({
	importAvailable,
	snapshot,
	tab,
}: {
	importAvailable: boolean;
	snapshot: RendererSnapshot;
	tab?: BrowseTabState;
}): PaletteAction[] {
	return [
		{ value: "refresh", label: "Refresh" },
		{ value: "new-tab", label: "New Tab" },
		...(tab ? [{ value: "close-tab", label: "Close Tab" }] : []),
		...(tab?.connectionId ? [{ value: "focus-path", label: "Focus Path Bar" }] : []),
		{ value: "new-connection", label: "New Connection" },
		...connectionScopedStaticActions(tab),
		...(importAvailable ? [{ value: "import-connections", label: "Import Connections" }] : []),
		{
			value: "toggle-inspector",
			label: snapshot.state.layout.inspectorOpen ? "Hide Inspector" : "Show Inspector",
		},
		{
			value: "toggle-transfers",
			label: snapshot.state.layout.transferDrawerOpen ? "Hide Activity" : "Show Activity",
		},
		{ value: "theme-system", label: "Use System Theme" },
		{ value: "theme-light", label: "Use Light Theme" },
		{ value: "theme-dark", label: "Use Dark Theme" },
		snapshot.state.layout.diagnosticsOpen
			? { value: "close-diagnostics", label: "Close Diagnostics" }
			: { value: "open-diagnostics", label: "Open Diagnostics" },
		{ value: "select-all", label: "Select All Loaded" },
		...(tab?.connectionId && tab.bucket ? [{ value: "upload", label: "Upload Files or Folders" }] : []),
	];
}

function connectionScopedStaticActions(tab: BrowseTabState | undefined): PaletteAction[] {
	return tab?.connectionId
		? [
				{ value: "edit-active-connection", label: "Edit Active Connection" },
				{ value: "test-active-connection", label: "Test Active Connection" },
				{ value: "add-manual-bucket", label: "Add Manual Bucket" },
				{ value: "refresh-buckets", label: "Refresh Buckets" },
			]
		: [];
}

function buildConnectionPaletteActions(
	connections: readonly RendererConnectionMetadata[],
	activeConnectionId?: ConnectionId,
	switchingConnectionId?: ConnectionId,
): PaletteAction[] {
	return connections.map((connection) => {
		const pending = connection.id === switchingConnectionId;
		const metadata = connectionMetadata(connection);
		return {
			...(connection.id === activeConnectionId ? { current: true } : {}),
			keywords: ["switch", "connection"],
			value: `connection:${connection.id}`,
			label: connection.displayName,
			metadata: pending ? `${metadata} · Switching…` : metadata,
			...(pending ? { pending: true } : {}),
		};
	});
}

function connectionMetadata(connection: RendererConnectionMetadata): string {
	return [getProviderTemplate(connection.provider).name, connection.region, connection.maskedAccessKeyId]
		.filter(Boolean)
		.join(" · ");
}

function buildBucketPaletteActions(
	buckets: readonly BucketSummary[],
	activeBucket?: BrowseTabState["bucket"],
	openingBucket?: string,
): PaletteAction[] {
	return buckets.map((bucket) => ({
		...(bucket.name === activeBucket ? { current: true } : {}),
		value: `bucket:${bucket.name}`,
		label: `Open Bucket: ${bucket.name}`,
		...(bucket.name === openingBucket ? { pending: true } : {}),
	}));
}

function withJumpPaletteAction(
	actions: PaletteAction[],
	{
		includeJumpAction,
		query,
		tab,
	}: {
		includeJumpAction: boolean;
		query: string;
		tab?: BrowseTabState;
	},
): PaletteAction[] {
	return includeJumpAction && query && tab?.connectionId && tab.bucket
		? [...actions, { value: `jump:${query}`, label: `Jump to Path: ${query}` }]
		: actions;
}

/**
 * Runs the palette command `value`. The palette closes as the command runs, so
 * the connection, tab and rows it acts on are the current ones, not the ones
 * the palette listed.
 */
export async function runPaletteAction(value: string): Promise<void> {
	completeCommandPaletteAction();
	if (
		!(await runPaletteWorkspaceCommand(value)) &&
		!(await runPaletteConnectionCommand(value)) &&
		!(await runPaletteObjectCommand(value))
	) {
		await runPaletteLocationCommand(value);
	}
	if (value === "new-tab") {
		window.setTimeout(() => {
			const activeTab = document.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
			activeTab?.focus();
			activeTab?.scrollIntoView({ block: "nearest", inline: "nearest" });
		});
	}
}

async function runPaletteWorkspaceCommand(value: string): Promise<boolean> {
	if (value === "refresh") {
		const { activeTab } = getActiveObjectSelection();
		if (activeTab) {
			await refreshPrefix(activeTab);
		}
		return true;
	}
	if (value === "new-tab") {
		await openNewTab();
		return true;
	}
	if (value === "close-tab") {
		await closeActiveTab();
		return true;
	}
	if (value === "focus-path") {
		focusPathInput();
		return true;
	}
	if (value === "toggle-inspector") {
		await toggleInspector();
		return true;
	}
	if (value === "toggle-transfers") {
		await toggleTransferDrawer();
		return true;
	}
	const themeMode = paletteActionThemeMode(value);
	if (themeMode) {
		setThemeMode(themeMode);
		return true;
	}
	if (value === "open-diagnostics") {
		await setDiagnosticsOpen(true);
		return true;
	}
	if (value === "close-diagnostics") {
		await setDiagnosticsOpen(false);
		return true;
	}
	return false;
}

async function runPaletteConnectionCommand(value: string): Promise<boolean> {
	const activeConnection = getRendererActiveConnection();
	if (value === "new-connection") {
		openNewConnectionDialog();
		return true;
	}
	if (value === "add-manual-bucket") {
		openManualBucketDialog("command-palette");
		return true;
	}
	if (value === "edit-active-connection") {
		if (activeConnection) {
			openConnectionEditor(activeConnection);
		}
		return true;
	}
	if (value === "test-active-connection") {
		if (activeConnection) {
			openConnectionEditor(activeConnection);
			await testConnectionFromEditor(activeConnection);
		}
		return true;
	}
	if (value === "import-connections") {
		if (isRendererImportAvailable()) {
			await loadImportCandidates();
		}
		return true;
	}
	if (value === "refresh-buckets") {
		if (activeConnection) {
			await refreshBuckets(activeConnection);
		}
		return true;
	}
	return false;
}

async function runPaletteObjectCommand(value: string): Promise<boolean> {
	const { activeTab, selectedRows } = getActiveObjectSelection();
	const selectedRow = selectedRows[0];
	if (value === "download") {
		await requestDownload();
		return true;
	}
	if (value === "download-options") {
		await requestDownload(true);
		return true;
	}
	if (value === "upload") {
		await requestUpload();
		return true;
	}
	if (value === "delete-selection") {
		await requestDelete();
		return true;
	}
	if (value === "rename-selection") {
		openRenameDialog();
		return true;
	}
	if (value === "copy-selection") {
		openRenameDialog(selectedRows, dialogSourceFromTab(activeTab), "copy");
		return true;
	}
	if (value === "calculate-folder-size") {
		const source = dialogSourceFromTab(activeTab);
		if (source) {
			await calculateFolderSize(selectedRows, source);
		}
		return true;
	}
	if (value === "preview-object") {
		if (selectedRow) {
			await previewObject(selectedRow.key);
		}
		return true;
	}
	if (value === "edit-tags") {
		if (selectedRow) {
			await openTagsDialog(selectedRow.key);
		}
		return true;
	}
	if (value === "edit-metadata") {
		if (selectedRow) {
			await openMetadataDialog(selectedRow.key);
		}
		return true;
	}
	if (value === "presign-object") {
		if (selectedRow) {
			await openPresignDialog(selectedRow.key);
		}
		return true;
	}
	if (value === "select-all") {
		await selectAllLoaded();
		return true;
	}
	if (value === "copy-key") {
		if (selectedRow) {
			await copySelection("key");
		}
		return true;
	}
	if (value === "copy-public-url") {
		if (activeTab?.bucket && selectedRows.length === 1 && selectedRow?.type !== "prefix") {
			await copySelection("public-url");
		}
		return true;
	}
	if (value === "copy-uri") {
		if (activeTab?.bucket) {
			await copySelection("uri");
		}
		return true;
	}
	return false;
}

async function runPaletteLocationCommand(value: string): Promise<void> {
	if (value.startsWith("connection:")) {
		await selectConnection(value.slice("connection:".length) as ConnectionId);
	} else if (value.startsWith("bucket:")) {
		await chooseBucket(value.slice("bucket:".length));
	} else if (value.startsWith("jump:")) {
		await jumpPath(value.slice("jump:".length));
	}
}
