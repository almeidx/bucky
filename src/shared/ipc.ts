import type { NativeMenuCommand } from "./commands.js";
import type {
	AppState,
	BrowseTabState,
	BucketSummary,
	CapabilityStatus,
	ConnectionId,
	CreateConnectionInput,
	CreateObjectRequest,
	DiagnosticEntry,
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
	NormalizedIpcResult,
	ObjectRow,
	OperationId,
	OperationReport,
	PresignRequest,
	PresignResult,
	PreviewRequest,
	PreviewResult,
	ProviderTemplate,
	RenamePlan,
	RendererConfig,
	RendererSnapshot,
	TabId,
	TransferId,
	TransferItem,
	UpdateConnectionInput,
	UploadRequest,
	ValidationResult,
} from "./types.js";

interface IpcInvokeChannel<Channel extends string, Args extends unknown[], Result, Normalized extends boolean> {
	readonly channel: Channel;
	/**
	 * Electron forwards only the message of a rejected invoke, so channels whose failures the
	 * renderer inspects (category, hint, status) answer with a `NormalizedIpcResult` value
	 * instead of rejecting. Preload unwraps it and throws the `NormalizedError`.
	 */
	readonly normalized: Normalized;
	/** Never set at runtime: carries the renderer-facing signature for the types below. */
	readonly signature?: (...args: Args) => Result;
}

function invoke<Args extends unknown[], Result>(): {
	<Channel extends string>(channel: Channel): IpcInvokeChannel<Channel, Args, Result, false>;
	<Channel extends string>(channel: Channel, errors: "normalized"): IpcInvokeChannel<Channel, Args, Result, true>;
} {
	return (channel: string, errors?: "normalized") => ({ channel, normalized: errors === "normalized" }) as never;
}

/**
 * Every request/response channel, keyed by the `window.bucky` method that calls it. Preload
 * builds those methods from this table and main must register a handler for each channel, so
 * an entry here plus its handler (and the hand-written e2e mock) is all a new method needs.
 */
export const IPC_INVOKE = {
	snapshot: invoke<[], RendererSnapshot>()("snapshot"),
	providers: invoke<[], ProviderTemplate[]>()("providers"),
	capabilities: invoke<[], CapabilityStatus>()("capabilities"),

	createConnection: invoke<[input: CreateConnectionInput], RendererSnapshot>()("connection:create"),
	updateConnection: invoke<[input: UpdateConnectionInput], RendererSnapshot>()("connection:update"),
	removeConnection: invoke<[id: ConnectionId], RendererSnapshot>()("connection:remove"),
	testConnection: invoke<[id: ConnectionId], ValidationResult>()("connection:test"),
	importCandidates: invoke<[], ImportCandidate[]>()("import:candidates"),
	importConnection: invoke<
		[candidateId: string, acceptedHttpWarning?: boolean, acceptPlaintextStorage?: boolean],
		RendererSnapshot
	>()("import:connection"),

	listBuckets: invoke<[id: ConnectionId], BucketSummary[]>()("bucket:list", "normalized"),
	deleteBucket: invoke<[connectionId: ConnectionId, bucket: string], void>()("bucket:delete", "normalized"),
	rememberBucketRegion: invoke<[connectionId: ConnectionId, bucket: string, region: string], RendererSnapshot>()(
		"bucket:remember-region",
	),
	bucketVersioning: invoke<[connectionId: ConnectionId, bucket: string], string | undefined>()("bucket:versioning"),
	listPrefix: invoke<[input: ListPrefixInput], ListPrefixResult>()("prefix:list", "normalized"),
	cancelListPrefixRequest: invoke<[requestId: string], void>()("prefix:list:cancel"),
	calculateFolderSize: invoke<[input: FolderSizeInput], FolderSizeResult>()("prefix:size", "normalized"),
	createObject: invoke<[request: CreateObjectRequest], ObjectRow>()("object:create", "normalized"),
	directJump: invoke<[connectionId: ConnectionId, bucket: string, path: string], DirectJumpResult>()("path:jump"),
	headObject: invoke<
		[connectionId: ConnectionId, bucket: string, key: string, includeTags?: boolean],
		HeadObjectDetails
	>()("object:head"),
	preview: invoke<[request: PreviewRequest], PreviewResult>()("object:preview"),
	cancelPreviewRequest: invoke<[requestId: string], void>()("object:preview:cancel"),
	presign: invoke<[request: PresignRequest], PresignResult>()("object:presign"),

	startDownload: invoke<[request: DownloadRequest], OperationReport>()("operation:download"),
	startUpload: invoke<[request: UploadRequest], OperationReport>()("operation:upload"),
	startDelete: invoke<
		[plan: { connectionId: ConnectionId; bucket: string; keys: string[]; prefixes: string[] }],
		OperationReport
	>()("operation:delete"),
	startRename: invoke<[connectionId: ConnectionId, plan: RenamePlan], OperationReport>()("operation:rename"),
	startTagEdit: invoke<
		[input: { connectionId: ConnectionId; bucket: string; key: string; tags: Record<string, string> }],
		OperationReport
	>()("operation:tag-edit"),
	startMetadataRewrite: invoke<[input: MetadataRewriteInput], OperationReport>()("operation:metadata-rewrite"),
	cancelTransfer: invoke<[id: TransferId], void>()("transfer:cancel"),
	retryTransfer: invoke<[id: TransferId], OperationReport>()("transfer:retry"),
	cancelOperation: invoke<[id: OperationId], void>()("operation:cancel"),
	retryOperation: invoke<[id: OperationId], OperationReport>()("operation:retry"),
	exportOperationReport: invoke<[id: OperationId], void>()("operation:export-report"),

	setDownloadPreferences: invoke<[directory: string | undefined, alwaysAsk: boolean], RendererSnapshot>()(
		"config:set-download-preferences",
	),
	setRowSoftCeiling: invoke<[ceiling: number], RendererSnapshot>()("config:set-row-soft-ceiling"),
	setVerboseLogging: invoke<[verbose: boolean], RendererSnapshot>()("config:set-verbose-logging"),

	chooseDirectory: invoke<[defaultPath?: string], string | undefined>()("platform:choose-directory"),
	chooseSavePath: invoke<[defaultPath?: string], string | undefined>()("platform:choose-save-path"),
	chooseUploadPaths: invoke<[], LocalUploadEntry[]>()("platform:choose-upload-paths"),
	localPathExists: invoke<[path: string], boolean>()("platform:path-exists"),
	revealPath: invoke<[path: string], void>()("platform:reveal"),
	openPath: invoke<[path: string], void>()("platform:open"),

	updateTab: invoke<[tab: BrowseTabState], AppState>()("state:update-tab"),
	closeTab: invoke<[tabId: TabId], AppState>()("state:close-tab"),
	setLayout: invoke<[layout: AppState["layout"]], AppState>()("state:set-layout"),
};

type InvokeTable = typeof IPC_INVOKE;
type InvokeSignature<Entry extends { signature?: unknown }> = NonNullable<Entry["signature"]>;
type InvokeByChannel = { [Method in keyof InvokeTable as InvokeTable[Method]["channel"]]: InvokeTable[Method] };
type Unvalidated<Args extends unknown[]> = { [Index in keyof Args]: unknown };

/** The renderer half of the contract: one promise-returning method per table entry. */
export type IpcInvokeApi = {
	[Method in keyof InvokeTable]: (
		...args: Parameters<InvokeSignature<InvokeTable[Method]>>
	) => Promise<ReturnType<InvokeSignature<InvokeTable[Method]>>>;
};

export type IpcInvokeChannelName = keyof InvokeByChannel;

/** What a main-process handler receives: the declared arity, with nothing validated yet. */
export type IpcHandlerArgs<Channel extends IpcInvokeChannelName> = Unvalidated<
	Parameters<InvokeSignature<InvokeByChannel[Channel]>>
>;

/** What a main-process handler must put on the wire for the channel. */
export type IpcHandlerResult<Channel extends IpcInvokeChannelName> = InvokeByChannel[Channel]["normalized"] extends true
	? NormalizedIpcResult<ReturnType<InvokeSignature<InvokeByChannel[Channel]>>>
	: ReturnType<InvokeSignature<InvokeByChannel[Channel]>>;

/** Main → renderer pushes. */
export interface IpcPushChannels {
	"diagnostics:changed": DiagnosticEntry[];
	"transfers:changed": TransferItem[];
	"reports:changed": OperationReport[];
	"config:changed": RendererConfig;
	"state:changed": AppState;
	"menu:command": NativeMenuCommand;
}

export type IpcPush = <Channel extends keyof IpcPushChannels>(
	channel: Channel,
	payload: IpcPushChannels[Channel],
) => void;

/**
 * Preload answers any of these by re-reading `snapshot` and handing the whole snapshot to
 * `onSnapshotChanged`; the pushed payloads themselves are not merged. Main therefore has to
 * push at least one of them whenever config, tab state or diagnostics move.
 */
export const SNAPSHOT_PUSH_CHANNELS = [
	"config:changed",
	"state:changed",
	"diagnostics:changed",
] as const satisfies readonly (keyof IpcPushChannels)[];

/** Renderer → main, one-way (`ipcRenderer.send` / `ipcMain.on`): carries a `NativeMenuState`. */
export const NATIVE_MENU_STATE_CHANNEL = "menu:state";
