import type {
	AppState,
	BrowseTabState,
	BucketSummary,
	CapabilityStatus,
	ConnectionId,
	CreateConnectionInput,
	CreateObjectRequest,
	DirectJumpResult,
	DownloadRequest,
	FolderSizeInput,
	FolderSizeResult,
	HeadObjectDetails,
	ImportCandidate,
	ListPrefixInput,
	ListPrefixResult,
	LocalUploadEntry,
	MetadataRewriteInput,
	ObjectRow,
	OperationId,
	OperationReport,
	PresignRequest,
	PresignResult,
	PreviewRequest,
	PreviewResult,
	ProviderTemplate,
	RenamePlan,
	RendererSnapshot,
	NativeMenuCommand,
	NativeMenuState,
	TabId,
	TransferId,
	TransferItem,
	UpdateConnectionInput,
	UploadRequest,
	ValidationResult,
} from "../shared/types.js";

export interface BuckyApi {
	snapshot: () => Promise<RendererSnapshot>;
	providers: () => Promise<ProviderTemplate[]>;
	capabilities: () => Promise<CapabilityStatus>;
	createConnection: (input: CreateConnectionInput) => Promise<RendererSnapshot>;
	updateConnection: (input: UpdateConnectionInput) => Promise<RendererSnapshot>;
	removeConnection: (id: ConnectionId) => Promise<RendererSnapshot>;
	importCandidates: () => Promise<ImportCandidate[]>;
	importConnection: (
		candidateId: string,
		acceptedHttpWarning?: boolean,
		acceptPlaintextStorage?: boolean,
	) => Promise<RendererSnapshot>;
	testConnection: (id: ConnectionId) => Promise<ValidationResult>;
	listBuckets: (id: ConnectionId) => Promise<BucketSummary[]>;
	deleteBucket: (connectionId: ConnectionId, bucket: string) => Promise<void>;
	rememberBucketRegion: (connectionId: ConnectionId, bucket: string, region: string) => Promise<RendererSnapshot>;
	bucketVersioning: (connectionId: ConnectionId, bucket: string) => Promise<string | undefined>;
	listPrefix: (input: ListPrefixInput) => Promise<ListPrefixResult>;
	createObject: (request: CreateObjectRequest) => Promise<ObjectRow>;
	cancelListPrefixRequest: (requestId: string) => Promise<void>;
	calculateFolderSize: (input: FolderSizeInput) => Promise<FolderSizeResult>;
	directJump: (connectionId: ConnectionId, bucket: string, path: string) => Promise<DirectJumpResult>;
	headObject: (
		connectionId: ConnectionId,
		bucket: string,
		key: string,
		includeTags?: boolean,
	) => Promise<HeadObjectDetails>;
	preview: (request: PreviewRequest) => Promise<PreviewResult>;
	cancelPreviewRequest: (requestId: string) => Promise<void>;
	presign: (request: PresignRequest) => Promise<PresignResult>;
	startDownload: (request: DownloadRequest) => Promise<OperationReport>;
	startUpload: (request: UploadRequest) => Promise<OperationReport>;
	startDelete: (plan: {
		connectionId: ConnectionId;
		bucket: string;
		keys: string[];
		prefixes: string[];
	}) => Promise<OperationReport>;
	startRename: (connectionId: ConnectionId, plan: RenamePlan) => Promise<OperationReport>;
	startTagEdit: (input: {
		connectionId: ConnectionId;
		bucket: string;
		key: string;
		tags: Record<string, string>;
	}) => Promise<OperationReport>;
	startMetadataRewrite: (input: MetadataRewriteInput) => Promise<OperationReport>;
	cancelTransfer: (id: TransferId) => Promise<void>;
	retryTransfer: (id: TransferId) => Promise<OperationReport>;
	cancelOperation: (id: OperationId) => Promise<void>;
	retryOperation: (id: OperationId) => Promise<OperationReport>;
	exportOperationReport: (id: OperationId) => Promise<void>;
	setDownloadPreferences: (directory: string | undefined, alwaysAsk: boolean) => Promise<RendererSnapshot>;
	setRowSoftCeiling: (ceiling: number) => Promise<RendererSnapshot>;
	setVerboseLogging: (verbose: boolean) => Promise<RendererSnapshot>;
	chooseDirectory: (defaultPath?: string) => Promise<string | undefined>;
	chooseSavePath: (defaultPath?: string) => Promise<string | undefined>;
	chooseUploadPaths: () => Promise<LocalUploadEntry[]>;
	droppedFilePaths: (files: File[], items?: DataTransferItem[]) => Promise<LocalUploadEntry[]>;
	localPathExists: (path: string) => Promise<boolean>;
	revealPath: (path: string) => Promise<void>;
	openPath: (path: string) => Promise<void>;
	updateTab: (tab: BrowseTabState) => Promise<AppState>;
	closeTab: (tabId: TabId) => Promise<AppState>;
	setLayout: (layout: AppState["layout"]) => Promise<AppState>;
	setNativeMenuState: (state: NativeMenuState) => void;
	onTransfersChanged: (callback: (items: TransferItem[]) => void) => () => void;
	onReportsChanged: (callback: (items: OperationReport[]) => void) => () => void;
	onSnapshotChanged: (callback: (snapshot: RendererSnapshot) => void) => () => void;
	onNativeMenuCommand: (callback: (command: NativeMenuCommand) => void) => () => void;
}

declare global {
	interface Window {
		bucky: BuckyApi;
	}
}
