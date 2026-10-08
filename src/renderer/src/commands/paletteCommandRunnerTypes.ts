import type { BrowseTabState, ConnectionId, ConnectionMetadata, ObjectRow } from "../../../shared/types.js";
import type { ManualBucketDialogOrigin } from "../state/dialogConnectionState.js";
import type { DialogSource } from "../state/dialogSources.js";

export interface PaletteCommandTarget {
	activeConnection?: ConnectionMetadata;
	activeTab?: BrowseTabState;
	importAvailable: boolean;
	selectedRows: ObjectRow[];
}

export interface PaletteCommandRunnerContext extends PaletteCommandTarget {
	chooseBucket: (bucket: string) => Promise<void>;
	calculateFolderSize: (rows: readonly ObjectRow[], source?: DialogSource) => Promise<void>;
	closeActiveTab: () => Promise<void>;
	copySelection: (kind: "key" | "uri" | "public-url") => Promise<void>;
	focusPathInput: () => void;
	jumpPath: (path: string) => Promise<void>;
	loadImportCandidates: () => Promise<void>;
	openConnectionEditor: (connection: ConnectionMetadata) => void;
	openCopySelectionDialog: (rows: ObjectRow[]) => void;
	openManualBucketDialog: (origin?: ManualBucketDialogOrigin) => void;
	openMetadataDialog: (key: string) => Promise<void>;
	openNewConnectionDialog: () => void;
	openNewTab: () => Promise<void>;
	openPresignDialog: (key: string) => Promise<void>;
	openRenameDialog: () => void;
	openTagsDialog: (key: string) => Promise<void>;
	previewObject: (key: string) => Promise<void>;
	refreshBuckets: (connection: ConnectionMetadata) => Promise<void>;
	refreshPrefix: (tab: BrowseTabState) => Promise<void>;
	requestDelete: () => Promise<void>;
	requestDownload: (forceOptions?: boolean) => Promise<void>;
	requestUpload: () => Promise<void>;
	selectAllLoaded: () => Promise<void>;
	selectConnection: (connectionId: ConnectionId) => Promise<void>;
	setDiagnosticsOpen: (open: boolean) => Promise<unknown>;
	testConnectionFromEditor: (connection: ConnectionMetadata) => Promise<void>;
	toggleInspector: () => Promise<void>;
	toggleTransferDrawer: () => Promise<void>;
}
