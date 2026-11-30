import type { BuckyApi } from "../../../../preload/api.js";
import type { BrowseTabState, BucketSummary, ConnectionId, ObjectRow, TabId } from "../../../../shared/types.js";
import type { BucketContextMenuState, ContextMenuState } from "../../state/contextMenuStore.js";
import type { ConnectionDialogSource, DialogSource } from "../../state/dialogSources.js";
import { setRendererSnapshot } from "../../state/rendererSnapshotStore.js";
import { makeSnapshot, makeState } from "../../test/appTestFixtures.js";
import { installMockApi } from "../../test/appTestRender.js";

const connectionId = "connection-1" as ConnectionId;
const tabId = "tab-1" as TabId;
const objectSource: DialogSource = {
	tabId,
	connectionId,
	bucket: "example-backups",
	prefix: "logs/",
};
const bucketSource: ConnectionDialogSource = { tabId, connectionId };

export function objectMenu(): ContextMenuState {
	return {
		x: 120,
		y: 240,
		source: objectSource,
		rows: [objectRow()],
	};
}

export function bucketMenu(): BucketContextMenuState {
	return {
		x: 120,
		y: 240,
		bucket: bucket(),
		source: bucketSource,
	};
}

export function activeTab(overrides: Partial<BrowseTabState> = {}): BrowseTabState {
	return {
		id: tabId,
		connectionId,
		bucket: "example-backups",
		prefix: "logs/",
		filterText: "",
		selectedKeys: [],
		selectedRowIds: [],
		loaded: true,
		historyBack: [],
		historyForward: [],
		...overrides,
	};
}

export function objectRow(): ObjectRow {
	return {
		id: "object:logs/app.json",
		type: "object",
		key: "logs/app.json",
		displayName: "app.json",
		size: 100,
		lastModified: "2026-06-22T00:00:00.000Z",
		etag: '"app"',
		storageClass: "STANDARD",
	};
}

export function bucket(): BucketSummary {
	return {
		name: "example-backups",
		status: "verified",
		manuallyPinned: false,
	};
}

/**
 * Puts the tab the menu fixtures were opened in (or a variation of it) into
 * the real stores as the active tab, behind a mock preload api.
 */
export function openMenuWorkspace(tabPatch: Partial<BrowseTabState> = {}): BuckyApi {
	const tab = activeTab(tabPatch);
	const snapshot = makeSnapshot({ ...makeState(), activeTabId: tab.id, tabs: [tab] });
	snapshot.config.connections = snapshot.config.connections.map((connection) => ({ ...connection, id: connectionId }));
	snapshot.config.defaultDownloadDirectory = "/downloads";
	const api = installMockApi(snapshot);
	setRendererSnapshot(snapshot);
	return api;
}
