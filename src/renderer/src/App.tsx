import {
  AlertTriangle,
  ArrowUp,
  Archive,
  Braces,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Edit3,
  File,
  Folder,
  FolderOpen,
  HardDriveDownload,
  Info,
  KeyRound,
  Link,
  ListFilter,
  Loader2,
  Monitor,
  Moon,
  PanelRight,
  Plus,
  RefreshCw,
  ShieldAlert,
  Sun,
  Tags,
  TerminalSquare,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  ButtonHTMLAttributes,
  DragEvent,
  FormEvent,
  KeyboardEvent,
  ReactElement,
  ReactNode,
  RefObject,
  useEffect,
  useRef,
  useState,
} from "react";
import type { BuckyApi } from "../../preload/api.js";
import {
  DEFAULT_PRESIGN_SECONDS,
  MAX_SIGV4_PRESIGN_SECONDS,
  SINGLE_COPY_LIMIT_BYTES,
} from "../../shared/constants.js";
import {
  buildRenamePlan,
  createDefaultTab,
  deleteConfirmationPlan,
  escapeKeyForDisplay,
  estimateLoadAll,
  filterRows,
  formatBytes,
  isBucketVersioningVisible,
  localRelativePathForKey,
  makeObjectRow,
  metadataRewriteRestoreWarning,
  normalizeUserMetadataKey,
  normalizeUserMetadataRecord,
  parentPrefixFor,
  renameDestinationKeyForRow,
  sortRows,
  validateMetadataRewrite,
  validateObjectTags,
} from "../../shared/model.js";
import { getProviderTemplate, PROVIDER_TEMPLATES } from "../../shared/providers.js";
import type {
  AppState,
  BrowseTabState,
  BrowseLocation,
  BucketSummary,
  ConnectionId,
  ConnectionMetadata,
  CreateConnectionInput,
  ConflictPolicy,
  DownloadRequest,
  HeadObjectDetails,
  ImportCandidate,
  NativeMenuCommand,
  NormalizedError,
  ObjectRow,
  OperationReport,
  PresignResult,
  PreviewResult,
  RemoteCopyMode,
  RemoteConflictPolicy,
  RenamePlan,
  RendererSnapshot,
  SortColumn,
  SortDirection,
  TransferItem,
  UpdateConnectionInput,
  UploadRequest,
  ValidationResult,
} from "../../shared/types.js";

type DialogState =
  | { kind: "none" }
  | {
      kind: "connection";
      connection?: ConnectionMetadata;
      testing?: boolean;
      validation?: ValidationResult;
      importCandidates?: ImportCandidate[];
      importError?: string;
      importHttpWarningCandidate?: ImportCandidate;
      importLoading?: boolean;
      importingCandidateId?: string;
    }
  | {
      kind: "confirm-remove-connection";
      connection: ConnectionMetadata;
      source?: ConnectionSelectionSource;
    }
  | {
      kind: "confirm-delete-bucket";
      bucket: BucketSummary;
      source: ConnectionDialogSource;
      typed: string;
    }
  | { kind: "manual-bucket"; bucket: string; source: ConnectionDialogSource }
  | {
      kind: "confirm-delete";
      keys: string[];
      prefixes: string[];
      source: DialogSource;
      plan: ReturnType<typeof deleteConfirmationPlan>;
      typed: string;
    }
  | {
      kind: "rename";
      rows: ObjectRow[];
      source: DialogSource;
      operation: RemoteCopyMode;
      destinationBucket: string;
      destinationPrefix: string;
      remoteConflictPolicy: RemoteConflictPolicy;
      singleObjectName?: string;
      typed: string;
      typedTarget?: "bucket" | "prefix";
      typedValue?: string;
    }
  | { kind: "tags"; source: DialogSource; key: string; tags: string }
  | {
      kind: "metadata";
      source: DialogSource;
      key: string;
      contentType: string;
      contentDisposition: string;
      contentEncoding: string;
      cacheControl: string;
      userMetadata: string;
      storageClass?: string;
      original: MetadataDialogValues;
    }
  | {
      kind: "presign";
      source: DialogSource;
      key: string;
      expires: number;
      filename: string;
      result?: PresignResult;
    }
  | {
      kind: "download";
      keys: string[];
      prefixes: string[];
      source: DialogSource;
      destination: string;
      destinationKind: NonNullable<DownloadRequest["destinationKind"]>;
      conflictPolicy: Exclude<ConflictPolicy, "ask">;
      rememberDefault: boolean;
      alwaysAsk: boolean;
    }
  | {
      kind: "upload";
      paths: string[];
      source: DialogSource;
      prefix: string;
      conflictPolicy: UploadRequest["conflictPolicy"];
    }
  | {
      kind: "load-all";
      source: DialogSource;
      reason: "filter" | "manual" | "sort";
      estimate: ReturnType<typeof estimateLoadAll>;
      filterText: string;
      loadedCount: number;
      sort?: { column: SortColumn; direction: SortDirection };
    }
  | {
      kind: "row-ceiling";
      loadedCount: number;
      ceiling: number;
      nextCeiling: number;
    }
  | {
      kind: "region-mismatch";
      connectionId: ConnectionId;
      bucket: string;
      currentRegion?: string;
      correctRegion: string;
      retryTab?: BrowseTabState;
      retryPath?: string;
    };

type MetadataDialogState = Extract<DialogState, { kind: "metadata" }>;
type DownloadDialogState = Extract<DialogState, { kind: "download" }>;
type UploadDialogState = Extract<DialogState, { kind: "upload" }>;
type RenameDialogState = Extract<DialogState, { kind: "rename" }>;
type RegionMismatchDialogState = Extract<DialogState, { kind: "region-mismatch" }>;

interface MetadataDialogValues {
  contentType?: string;
  contentDisposition?: string;
  contentEncoding?: string;
  cacheControl?: string;
  userMetadata: Record<string, string>;
}

interface DialogSource {
  tabId: BrowseTabState["id"];
  connectionId: ConnectionId;
  bucket: string;
  prefix: string;
}

interface ConnectionDialogSource {
  tabId: BrowseTabState["id"];
  connectionId: ConnectionId;
}

interface BucketSelectionSource extends ConnectionDialogSource {
  bucket?: string;
  prefix: string;
}

interface ConnectionSelectionSource {
  tabId: BrowseTabState["id"];
  connectionId?: ConnectionId;
  bucket?: string;
  prefix: string;
}

type CopyContextSource = DialogSource | ConnectionDialogSource;

interface RowPageState {
  rows: ObjectRow[];
  continuationToken?: string;
  isTruncated: boolean;
  loading: boolean;
  status: string;
  fullyLoaded: boolean;
}

interface RegionRetryOptions {
  regionAdoptionAttempted?: boolean;
  source?: DialogSource;
  staleStatus?: string;
}

const OBJECT_TABLE_SORT_COLUMNS = [
  "name",
  "type",
  "size",
  "lastModified",
] as const satisfies readonly SortColumn[];
type ObjectTableSortColumn = (typeof OBJECT_TABLE_SORT_COLUMNS)[number];
const OBJECT_TABLE_SORT_COLUMN_SET = new Set<SortColumn>(OBJECT_TABLE_SORT_COLUMNS);

const SORT_COLUMN_LABELS: Record<ObjectTableSortColumn, string> = {
  name: "Name",
  type: "Type",
  size: "Size",
  lastModified: "Last modified",
};

interface BucketListNotice {
  kind: "loading" | "error";
  message: string;
  title?: string;
}

interface PaletteAction {
  value: string;
  label: string;
}

interface StatusWarning {
  key: string;
  message: string;
}

interface ContextMenuState {
  x: number;
  y: number;
  source: DialogSource;
  rows: ObjectRow[];
}

interface BucketContextMenuState {
  x: number;
  y: number;
  bucket: BucketSummary;
  source: ConnectionDialogSource;
}

interface LoadAllRequestState {
  requestId: string;
  loadedCount: number;
  canceling: boolean;
}

interface LoadAllCancelState {
  requestId?: string;
  canceled: boolean;
  rowsLoaded: number;
}

interface PreviewRequestState {
  requestId: string;
  key: string;
  canceling: boolean;
}

interface PreviewCancelState {
  requestId: string;
  key: string;
  canceled: boolean;
}

interface PageListRequestState {
  requestId: string;
  kind: "refresh" | "prefetch";
  canceling: boolean;
}

interface PageListCancelState {
  requestId: string;
  kind: "refresh" | "prefetch";
  canceled: boolean;
}

type ThemeMode = "system" | "light" | "dark";

const api: BuckyApi = window.bucky;
const THEME_MODE_STORAGE_KEY = "bucky.themeMode";
const NO_METADATA_CHANGES_WARNING = "No metadata changes were provided.";
const DUPLICATE_TAG_KEYS_WARNING = "Tag keys are case-insensitive and must be unique.";
const DUPLICATE_USER_METADATA_KEYS_WARNING =
  "User metadata keys are case-insensitive and must be unique.";
const STALE_LOAD_ALL_STATUS =
  "Load all context changed. Open the load-all action again to continue.";
const STALE_TAB_ACTIVATION_STATUS = "Tab activation changed. Select the tab again to load it.";
const STALE_TAB_LIFECYCLE_STATUS = "Tab context changed. Repeat the tab action to continue.";
const STALE_DIRECT_JUMP_STATUS = "Path context changed. Submit the path again to continue.";
const STALE_PREFIX_NAVIGATION_STATUS =
  "Navigation context changed. Repeat the navigation to continue.";
const STALE_VIEW_STATE_STATUS = "View state changed. Repeat the action to continue.";
const STALE_DOWNLOAD_SELECTION_STATUS =
  "Download selection changed. Select the items again to start a download.";
const STALE_UPLOAD_TARGET_STATUS =
  "Upload target changed. Choose the files or folders again to upload.";
const STALE_COPY_STATUS = "Copy context changed. Repeat the copy action to continue.";
const MAX_NAVIGATION_HISTORY = 50;
const HISTORY_MOUSE_BACK_BUTTON = 3;
const HISTORY_MOUSE_FORWARD_BUTTON = 4;
const HISTORY_MOUSE_DUPLICATE_WINDOW_MS = 250;

export default function App(): ReactElement {
  const [snapshot, setSnapshot] = useState<RendererSnapshot | undefined>();
  const [buckets, setBuckets] = useState<BucketSummary[]>([]);
  const [bucketListNotice, setBucketListNotice] = useState<BucketListNotice | undefined>();
  const [testingConnectionId, setTestingConnectionId] = useState<ConnectionId | undefined>();
  const [startupError, setStartupError] = useState<string | undefined>();
  const [page, setPage] = useState<RowPageState>({
    rows: [],
    isTruncated: false,
    loading: false,
    status: "No prefix loaded.",
    fullyLoaded: false,
  });
  const [inspector, setInspector] = useState<HeadObjectDetails | undefined>();
  const [preview, setPreview] = useState<PreviewResult | undefined>();
  const [dialog, setDialog] = useState<DialogState>({ kind: "none" });
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteQuery, setPaletteQuery] = useState("");
  const [paletteQuerySeeded, setPaletteQuerySeeded] = useState(false);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | undefined>();
  const [bucketContextMenu, setBucketContextMenu] = useState<BucketContextMenuState | undefined>();
  const [draggingUpload, setDraggingUpload] = useState(false);
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => loadThemeMode());
  const [transfers, setTransfers] = useState<TransferItem[]>([]);
  const [reports, setReports] = useState<OperationReport[]>([]);
  const [dismissedWarningKeys, setDismissedWarningKeys] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const [selectedIndexAnchor, setSelectedIndexAnchor] = useState<number | undefined>();
  const [focusedRowId, setFocusedRowId] = useState<string | undefined>();
  const [pageListRequest, setPageListRequest] = useState<PageListRequestState | undefined>();
  const [loadAllRequest, setLoadAllRequest] = useState<LoadAllRequestState | undefined>();
  const [previewRequest, setPreviewRequest] = useState<PreviewRequestState | undefined>();
  const snapshotRef = useRef<RendererSnapshot | undefined>(undefined);
  const tableRef = useRef<HTMLDivElement>(null);
  const pathInputRef = useRef<HTMLInputElement>(null);
  const filterInputRef = useRef<HTMLInputElement>(null);
  const prefetchContinuationRef = useRef<string | undefined>(undefined);
  const requestSequenceRef = useRef(0);
  const objectDetailsRequestRef = useRef(0);
  const directJumpRequestRef = useRef(0);
  const bucketListRequestRef = useRef(0);
  const tabActivationRequestRef = useRef(0);
  const pageListCancelRef = useRef<PageListCancelState | undefined>(undefined);
  const loadAllCancelRef = useRef<LoadAllCancelState | undefined>(undefined);
  const previewCancelRef = useRef<PreviewCancelState | undefined>(undefined);
  const loadInitialSnapshotRef = useRef<(() => Promise<void>) | undefined>(undefined);
  const historyMouseEventRef = useRef<{ button: number; timeStamp: number } | undefined>(undefined);
  const activeTabValue = snapshot?.state.tabs.find((tab) => tab.id === snapshot.state.activeTabId);
  const activeConnectionValue = snapshot?.config.connections.find(
    (connection) => connection.id === activeTabValue?.connectionId,
  );
  const selectedRows = (() => {
    if (!activeTabValue) {
      return [];
    }
    const selected = new Set(selectedRowIdsForTab(activeTabValue));
    return page.rows.filter((row) => selected.has(row.id));
  })();
  const visibleRows = (() => {
    const filtered = filterRows(page.rows, activeTabValue?.filterText ?? "");
    if (activeTabValue?.sort && OBJECT_TABLE_SORT_COLUMN_SET.has(activeTabValue.sort.column)) {
      return sortRows(filtered, activeTabValue.sort.column, activeTabValue.sort.direction);
    }
    return filtered;
  })();
  const activeConnectionRegion = activeTabValue?.bucket
    ? (activeConnectionValue?.bucketRegions[activeTabValue.bucket] ?? activeConnectionValue?.region)
    : activeConnectionValue?.region;
  const browserStatusLocation = activeConnectionValue
    ? `${activeConnectionValue.displayName}${activeConnectionRegion ? ` · ${activeConnectionRegion}` : ""}`
    : undefined;

  function applySnapshot(next: RendererSnapshot): void {
    snapshotRef.current = next;
    setSnapshot(next);
  }

  function latestActiveTab(): BrowseTabState | undefined {
    const latest = snapshotRef.current ?? snapshot;
    return latest?.state.tabs.find((tab) => tab.id === latest.state.activeTabId);
  }

  function applyLayoutState(state: AppState): void {
    const latest = snapshotRef.current ?? snapshot;
    if (!latest) {
      return;
    }
    applySnapshot({
      ...latest,
      state: {
        ...latest.state,
        layout: state.layout,
      },
    });
  }

  function applyConfigState(
    next: RendererSnapshot,
    mergeConfig: (
      current: RendererSnapshot["config"],
      incoming: RendererSnapshot["config"],
    ) => RendererSnapshot["config"],
  ): void {
    const latest = snapshotRef.current ?? snapshot;
    if (!latest) {
      return;
    }
    applySnapshot({
      ...latest,
      config: mergeConfig(latest.config, next.config),
    });
  }

  function applyConfigSnapshot(next: RendererSnapshot): void {
    applyConfigState(next, (_current, incoming) => incoming);
  }

  function applyRowSoftCeilingSnapshot(next: RendererSnapshot): void {
    applyConfigState(next, (current, incoming) => ({
      ...current,
      rowSoftCeiling: incoming.rowSoftCeiling,
    }));
  }

  function applyDownloadPreferencesSnapshot(next: RendererSnapshot): void {
    applyConfigState(next, (current, incoming) => {
      const merged = {
        ...current,
        alwaysAskDownloadDirectory: incoming.alwaysAskDownloadDirectory,
      };
      if (incoming.defaultDownloadDirectory === undefined) {
        delete merged.defaultDownloadDirectory;
      } else {
        merged.defaultDownloadDirectory = incoming.defaultDownloadDirectory;
      }
      return merged;
    });
  }

  function applyVerboseLoggingSnapshot(next: RendererSnapshot): void {
    applyConfigState(next, (current, incoming) => ({
      ...current,
      verboseLogging: incoming.verboseLogging,
    }));
  }

  useEffect(() => {
    snapshotRef.current = snapshot;
  }, [snapshot]);

  useEffect(() => {
    applyThemeMode(themeMode);
  }, [themeMode]);

  useEffect(() => {
    void loadInitialSnapshotRef.current?.();
    const unsubscribeTransfers = api.onTransfersChanged(setTransfers);
    const unsubscribeReports = api.onReportsChanged(setReports);
    const unsubscribeSnapshot = api.onSnapshotChanged(applySnapshot);
    return () => {
      unsubscribeTransfers();
      unsubscribeReports();
      unsubscribeSnapshot();
    };
  }, []);

  async function loadInitialSnapshot(): Promise<void> {
    setStartupError(undefined);
    try {
      const next = await api.snapshot();
      applySnapshot(next);
      setTransfers(next.transfers);
      setReports((current) => (current.length > 0 ? current : next.state.recentReports));
      const active = next.state.tabs.find((tab) => tab.id === next.state.activeTabId);
      if (active?.connectionId && active.bucket) {
        const startupConnectionSource = connectionDialogSourceFromTab(active);
        void loadBucketsWithVisibleBucket(active.connectionId, active.bucket, "unverified", {
          showErrorNotice: true,
          source: startupConnectionSource,
        });
      } else if (active?.connectionId) {
        void loadBuckets(active.connectionId, { source: connectionDialogSourceFromTab(active) });
      }
      if (active?.connectionId && active.bucket) {
        const startupSource = dialogSourceFromTab(active);
        const cancelState = beginPageListRequest("refresh");
        setPage((current) => ({
          ...current,
          loading: true,
          status: "Loading prefix.",
        }));
        void api
          .listPrefix({
            connectionId: active.connectionId,
            bucket: active.bucket,
            prefix: active.prefix,
            requestId: cancelState.requestId,
          })
          .then(
            async (result) => {
              if (!isCurrentPageListRequest(cancelState)) {
                return;
              }
              if (startupSource && !isActiveDialogSource(latestActiveTab(), startupSource)) {
                setPage((current) => ({
                  ...current,
                  loading: false,
                  status: STALE_TAB_ACTIVATION_STATUS,
                }));
                return;
              }
              if (cancelState.canceled) {
                setCanceledPageList(cancelState);
                return;
              }
              const reachedCeiling = isRowSoftCeilingReached(
                result.rows.length,
                result.isTruncated,
                next.config.rowSoftCeiling,
              );
              setPage({
                rows: result.rows,
                continuationToken: result.continuationToken,
                isTruncated: result.isTruncated,
                loading: false,
                status: reachedCeiling
                  ? `Loaded ${result.rows.length.toLocaleString()} rows; row soft ceiling reached.`
                  : result.statusMessage,
                fullyLoaded: !result.isTruncated,
              });
              if (reachedCeiling) {
                openRowSoftCeilingDialog(result.rows.length, next.config.rowSoftCeiling);
              }
              const nextTab = {
                ...active,
                loaded: true,
                selectedKeys: [],
                selectedRowIds: [],
              };
              if (!isCurrentPageListRequest(cancelState)) {
                return;
              }
              let state: AppState;
              try {
                state = await api.updateTab(nextTab);
              } catch (error) {
                if (!isCurrentPageListRequest(cancelState)) {
                  return;
                }
                setPage((current) => ({
                  ...current,
                  loading: false,
                  status: `Prefix state update failed: ${userActionErrorMessage(error)}`,
                }));
                return;
              }
              if (!isCurrentPageListRequest(cancelState)) {
                return;
              }
              if (
                startupSource &&
                (!isActiveDialogSource(latestActiveTab(), startupSource) ||
                  !isActiveDialogSourceInState(state, startupSource))
              ) {
                setPage((current) => ({
                  ...current,
                  loading: false,
                  status: STALE_TAB_ACTIVATION_STATUS,
                }));
                return;
              }
              const currentSnapshot = snapshotRef.current ?? snapshot;
              if (currentSnapshot) {
                applySnapshot({ ...currentSnapshot, state });
              }
            },
            (error: unknown) => {
              if (!isCurrentPageListRequest(cancelState)) {
                return;
              }
              if (startupSource && !isActiveDialogSource(latestActiveTab(), startupSource)) {
                setPage((current) => ({
                  ...current,
                  loading: false,
                  status: STALE_TAB_ACTIVATION_STATUS,
                }));
                return;
              }
              if (cancelState.canceled) {
                setCanceledPageList(cancelState);
                return;
              }
              const normalized = normalizedProviderError(error);
              if (
                normalized?.category === "region-mismatch" &&
                active.connectionId &&
                normalized.correctRegion &&
                active.bucket
              ) {
                const connection = next.config.connections.find(
                  (item) => item.id === active.connectionId,
                );
                if (
                  shouldOfferRegionAdoption(connection, active.bucket, normalized.correctRegion)
                ) {
                  setDialog({
                    kind: "region-mismatch",
                    connectionId: active.connectionId,
                    bucket: active.bucket,
                    currentRegion: connection?.bucketRegions[active.bucket] ?? connection?.region,
                    correctRegion: normalized.correctRegion,
                    retryTab: active,
                  });
                }
              }
              setPage((current) => ({
                ...current,
                loading: false,
                status: "Refresh to load.",
              }));
            },
          )
          .finally(() => finishPageListRequest(cancelState));
      }
    } catch (error) {
      setStartupError(userActionErrorMessage(error));
      setPage((current) => ({
        ...current,
        loading: false,
        status: "Startup failed.",
      }));
    }
  }
  loadInitialSnapshotRef.current = loadInitialSnapshot;

  useEffect(() => {
    const listener = (event: globalThis.KeyboardEvent) => {
      if (
        event.key === "Escape" &&
        shouldHandleObjectSelectionShortcut(event.target) &&
        hasActiveObjectSelection()
      ) {
        event.preventDefault();
        void clearSelectedRows();
      }
      if (
        event.key === "Delete" &&
        shouldHandleObjectSelectionShortcut(event.target) &&
        selectedRows.length > 0
      ) {
        event.preventDefault();
        void requestDelete();
      }
      if (
        event.key === "F2" &&
        shouldHandleObjectSelectionShortcut(event.target) &&
        selectedRows.length > 0
      ) {
        event.preventDefault();
        openRenameDialog(undefined, undefined, "move", "single-object");
      }
      if (isPreviewShortcutKey(event.key) && shouldHandleObjectSelectionShortcut(event.target)) {
        const row = previewShortcutRow();
        if (row || hasActiveObjectSelection() || tableHasKeyboardFocus()) {
          event.preventDefault();
        }
        if (row) {
          void previewObject(row.key);
        }
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        openCommandPalette();
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "l") {
        event.preventDefault();
        focusPathInput();
      }
      if (
        (event.ctrlKey || event.metaKey) &&
        event.key.toLowerCase() === "f" &&
        shouldHandleObjectSelectionShortcut(event.target)
      ) {
        event.preventDefault();
        focusFilterInput();
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "r") {
        event.preventDefault();
        const tab = activeTabValue;
        if (tab) {
          void refreshPrefix(tab);
        }
      }
      if (
        (event.ctrlKey || event.metaKey) &&
        event.key.toLowerCase() === "w" &&
        !isEditableTarget(event.target)
      ) {
        event.preventDefault();
        void closeActiveTab();
      }
      if (
        (event.ctrlKey || event.metaKey) &&
        event.key.toLowerCase() === "i" &&
        !isEditableTarget(event.target)
      ) {
        event.preventDefault();
        void toggleInspector();
      }
      if (
        (event.ctrlKey || event.metaKey) &&
        event.key.toLowerCase() === "d" &&
        !isEditableTarget(event.target)
      ) {
        event.preventDefault();
        void requestDownload();
      }
      if (
        (event.ctrlKey || event.metaKey) &&
        event.key.toLowerCase() === "u" &&
        !isEditableTarget(event.target)
      ) {
        event.preventDefault();
        void requestUpload();
      }
      if (
        (event.ctrlKey || event.metaKey) &&
        event.key.toLowerCase() === "c" &&
        !isEditableTarget(event.target)
      ) {
        event.preventDefault();
        void copySelection(event.shiftKey ? "uri" : "key");
      }
      if (
        (event.ctrlKey || event.metaKey) &&
        event.key.toLowerCase() === "a" &&
        !isEditableTarget(event.target)
      ) {
        event.preventDefault();
        void selectAllLoaded();
      }
    };
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  });

  useEffect(() => {
    if (!preview && !previewRequest) {
      return undefined;
    }
    const closeOnEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closePreviewOverlay();
      }
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [preview, previewRequest]);

  useEffect(() => {
    const suppressNativeHistoryNavigation = (event: globalThis.MouseEvent) => {
      if (isHistoryMouseButton(event.button)) {
        event.preventDefault();
      }
    };
    const navigateFromMouseButton = (event: globalThis.MouseEvent) => {
      if (!isHistoryMouseButton(event.button)) {
        return;
      }
      event.preventDefault();
      if (shouldIgnoreHistoryMouseNavigation() || isDuplicateHistoryMouseEvent(event)) {
        return;
      }
      void navigateHistory(event.button === HISTORY_MOUSE_BACK_BUTTON ? "back" : "forward");
    };
    window.addEventListener("mousedown", suppressNativeHistoryNavigation, { capture: true });
    window.addEventListener("mouseup", navigateFromMouseButton, { capture: true });
    window.addEventListener("auxclick", navigateFromMouseButton, { capture: true });
    return () => {
      window.removeEventListener("mousedown", suppressNativeHistoryNavigation, { capture: true });
      window.removeEventListener("mouseup", navigateFromMouseButton, { capture: true });
      window.removeEventListener("auxclick", navigateFromMouseButton, { capture: true });
    };
  });

  function openCommandPalette(query = ""): void {
    setPaletteQuery(query);
    setPaletteQuerySeeded(Boolean(query));
    setPaletteOpen(true);
  }

  function updatePaletteQuery(value: string): void {
    setPaletteQuery(value);
    setPaletteQuerySeeded(false);
  }

  function focusPathInput(): void {
    pathInputRef.current?.focus();
    pathInputRef.current?.select();
  }

  function focusFilterInput(): void {
    filterInputRef.current?.focus();
    filterInputRef.current?.select();
  }

  async function runNativeMenuCommand(command: NativeMenuCommand): Promise<void> {
    const tab = activeTabValue;
    if (command === "command-palette") {
      openCommandPalette();
    } else if (command === "new-connection") {
      setDialog({ kind: "connection" });
    } else if (command === "edit-connection" && activeConnectionValue) {
      openConnectionEditor(activeConnectionValue);
    } else if (
      command === "import-connections" &&
      snapshot &&
      (snapshot.capabilities.importAwsReadable || snapshot.capabilities.importRcloneReadable)
    ) {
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
      await copySelection("uri");
    } else if (command === "select-all") {
      await selectAllLoaded();
    } else if (command === "toggle-inspector") {
      await toggleInspector();
    } else if (command === "toggle-transfers") {
      await toggleTransferDrawer();
    } else if (command === "toggle-diagnostics" && snapshot) {
      await setDiagnosticsOpen(!snapshot.state.layout.diagnosticsOpen);
    } else if (command === "back") {
      await navigateHistory("back");
    } else if (command === "forward") {
      await navigateHistory("forward");
    } else if (command === "up") {
      await navigateUp();
    } else if (command === "focus-path") {
      focusPathInput();
    } else if (command === "refresh" && tab) {
      await refreshPrefix(tab);
    }
  }

  useEffect(() => api.onNativeMenuCommand((command) => void runNativeMenuCommand(command)));

  useEffect(() => {
    if (!contextMenu && !bucketContextMenu) {
      return undefined;
    }
    const close = () => {
      setContextMenu(undefined);
      setBucketContextMenu(undefined);
    };
    const closeOnEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        close();
      }
    };
    window.addEventListener("click", close);
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      window.removeEventListener("click", close);
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [bucketContextMenu, contextMenu]);

  async function loadBuckets(
    connectionId: ConnectionId,
    options: { preserveOnError?: boolean; source?: ConnectionDialogSource } = {},
  ): Promise<void> {
    const requestId = beginBucketListRequest();
    setBucketListNotice({ kind: "loading", message: "Loading buckets." });
    try {
      const nextBuckets = await api.listBuckets(connectionId);
      if (!isCurrentBucketListRequest(requestId)) {
        return;
      }
      if (options.source && !isActiveConnectionDialogSource(latestActiveTab(), options.source)) {
        setBucketListNotice(undefined);
        return;
      }
      setBuckets(nextBuckets);
      setBucketListNotice(undefined);
    } catch (error) {
      if (!isCurrentBucketListRequest(requestId)) {
        return;
      }
      if (options.source && !isActiveConnectionDialogSource(latestActiveTab(), options.source)) {
        setBucketListNotice(undefined);
        return;
      }
      if (!options.preserveOnError) {
        setBuckets([]);
      }
      setBucketListNotice({
        kind: "error",
        message: bucketDiscoveryErrorMessage(error),
        title: options.preserveOnError ? "Bucket refresh failed" : "Bucket discovery failed",
      });
    }
  }

  async function loadBucketsWithVisibleBucket(
    connectionId: ConnectionId,
    bucket: string,
    status: BucketSummary["status"] = "verified",
    options: { showErrorNotice?: boolean; source?: ConnectionDialogSource } = {},
  ): Promise<void> {
    const requestId = beginBucketListRequest();
    setBucketListNotice({ kind: "loading", message: "Loading buckets." });
    try {
      const nextBuckets = upsertVisibleBucket(await api.listBuckets(connectionId), bucket, status);
      if (!isCurrentBucketListRequest(requestId)) {
        return;
      }
      if (options.source && !isActiveConnectionDialogSource(latestActiveTab(), options.source)) {
        setBucketListNotice(undefined);
        return;
      }
      setBuckets(nextBuckets);
      setBucketListNotice(undefined);
    } catch (error) {
      if (!isCurrentBucketListRequest(requestId)) {
        return;
      }
      if (options.source && !isActiveConnectionDialogSource(latestActiveTab(), options.source)) {
        setBucketListNotice(undefined);
        return;
      }
      setBuckets((current) => upsertVisibleBucket(current, bucket, status));
      setBucketListNotice(
        options.showErrorNotice
          ? {
              kind: "error",
              message: bucketDiscoveryErrorMessage(error),
              title: "Bucket discovery failed",
            }
          : undefined,
      );
    }
  }

  function updateVisibleBucketStatus(
    bucketName: string,
    status: BucketSummary["status"],
    error?: NormalizedError,
  ): void {
    setBuckets((current) => {
      const index = current.findIndex((bucket) => bucket.name === bucketName);
      if (index === -1) {
        return [
          ...current,
          {
            name: bucketName,
            status,
            error: status === "error" ? error : undefined,
            manuallyPinned: true,
          },
        ];
      }
      const bucket = current[index]!;
      const next = [...current];
      next[index] = {
        ...bucket,
        status,
        error: status === "error" ? error : undefined,
      };
      return next;
    });
  }

  async function updateActiveTab(
    patch: Partial<BrowseTabState>,
    options: { source?: ConnectionSelectionSource; staleStatus?: string } = {},
  ): Promise<boolean> {
    const current = activeTabValue ?? createDefaultTab();
    const next = { ...current, ...patch };
    const state = await api.updateTab(next);
    if (
      options.source &&
      (!isActiveConnectionSelectionSource(latestActiveTab(), options.source) ||
        !isTabActivationTargetInState(state, next))
    ) {
      setPage((pageState) => ({
        ...pageState,
        loading: false,
        status: options.staleStatus ?? STALE_VIEW_STATE_STATUS,
      }));
      return false;
    }
    const currentSnapshot = snapshotRef.current ?? snapshot;
    if (currentSnapshot) {
      applySnapshot({ ...currentSnapshot, state });
    }
    return true;
  }

  function clearBrowserSelection(): void {
    invalidateDirectJumpRequest();
    invalidatePageListRequest();
    invalidateLoadAllRequest();
    clearInspectorDetails();
    setPreview(undefined);
    setSelectedIndexAnchor(undefined);
    setFocusedRowId(undefined);
    setContextMenu(undefined);
    setBucketContextMenu(undefined);
  }

  async function clearSelectedRows(): Promise<void> {
    const tab = activeTabValue;
    if (!tab) {
      return;
    }
    const hasSelection = tab.selectedKeys.length > 0 || (tab.selectedRowIds?.length ?? 0) > 0;
    if (!hasSelection && !focusedRowId) {
      return;
    }
    if (hasSelection) {
      const updated = await updateViewState(
        { selectedKeys: [], selectedRowIds: [] },
        "Selection clear failed",
      );
      if (!updated) {
        return;
      }
    }
    setSelectedIndexAnchor(undefined);
    setFocusedRowId(undefined);
    setContextMenu(undefined);
    setBucketContextMenu(undefined);
    clearInspectorDetails();
    setPreview(undefined);
  }

  function isHistoryMouseButton(button: number): boolean {
    return button === HISTORY_MOUSE_BACK_BUTTON || button === HISTORY_MOUSE_FORWARD_BUTTON;
  }

  function shouldIgnoreHistoryMouseNavigation(): boolean {
    return (
      dialog.kind !== "none" ||
      paletteOpen ||
      Boolean(contextMenu) ||
      Boolean(bucketContextMenu) ||
      isPreviewOverlayOpen()
    );
  }

  function shouldHandleObjectSelectionShortcut(target: EventTarget | null): boolean {
    return (
      !isEditableTarget(target) &&
      dialog.kind === "none" &&
      !paletteOpen &&
      !contextMenu &&
      !bucketContextMenu &&
      !isPreviewOverlayOpen()
    );
  }

  function isPreviewOverlayOpen(): boolean {
    return Boolean(preview || previewRequest || document.querySelector(".preview-popover"));
  }

  function hasActiveObjectSelection(): boolean {
    const tab = activeTabValue;
    return Boolean(tab && (tab.selectedKeys.length > 0 || (tab.selectedRowIds?.length ?? 0) > 0));
  }

  function tableHasKeyboardFocus(): boolean {
    const activeElement = document.activeElement;
    return Boolean(activeElement && tableRef.current?.contains(activeElement));
  }

  function previewShortcutRow(): ObjectRow | undefined {
    const selected = selectedRows.length === 1 ? selectedRows[0] : undefined;
    if (isPreviewableObjectRow(selected)) {
      return selected;
    }
    if (!tableHasKeyboardFocus()) {
      return undefined;
    }
    const tab = activeTabValue;
    if (!tab) {
      return undefined;
    }
    const row = visibleRows[currentKeyboardRowIndex(tab) ?? 0];
    return isPreviewableObjectRow(row) ? row : undefined;
  }

  function isDuplicateHistoryMouseEvent(event: globalThis.MouseEvent): boolean {
    const last = historyMouseEventRef.current;
    if (
      last?.button === event.button &&
      Math.abs(event.timeStamp - last.timeStamp) < HISTORY_MOUSE_DUPLICATE_WINDOW_MS
    ) {
      return true;
    }
    historyMouseEventRef.current = { button: event.button, timeStamp: event.timeStamp };
    return false;
  }

  function locationFromTab(tab: BrowseTabState): BrowseLocation {
    return {
      connectionId: tab.connectionId,
      bucket: tab.bucket,
      prefix: tab.prefix,
    };
  }

  function historyForDestination(
    tab: BrowseTabState,
    destination: BrowseLocation,
  ): Pick<BrowseTabState, "historyBack" | "historyForward"> {
    const current = locationFromTab(tab);
    const sameBucket =
      current.connectionId === destination.connectionId && current.bucket === destination.bucket;
    if (!sameBucket) {
      return { historyBack: [], historyForward: [] };
    }
    if (current.prefix === destination.prefix) {
      return {
        historyBack: tab.historyBack ?? [],
        historyForward: tab.historyForward ?? [],
      };
    }
    return {
      historyBack: trimNavigationHistory([...(tab.historyBack ?? []), current]),
      historyForward: [],
    };
  }

  function trimNavigationHistory(history: BrowseLocation[]): BrowseLocation[] {
    return history.slice(-MAX_NAVIGATION_HISTORY);
  }

  function shellStatusForTab(tab?: BrowseTabState): string {
    if (!tab?.connectionId) {
      return "Choose a connection.";
    }
    if (!tab.bucket) {
      return "Choose a bucket.";
    }
    return "Refresh to load.";
  }

  async function openNewTab(): Promise<void> {
    const source = connectionSelectionSourceFromTab(activeTabValue);
    const next = createDefaultTab();
    invalidateBucketListRequest();
    let state: AppState;
    try {
      state = await api.updateTab(next);
    } catch (error) {
      setPage((current) => ({
        ...current,
        status: `New tab failed: ${userActionErrorMessage(error)}`,
      }));
      return;
    }
    if (
      (source && !isActiveConnectionSelectionSource(latestActiveTab(), source)) ||
      !isTabActivationTargetInState(state, next)
    ) {
      setPage((current) => ({
        ...current,
        loading: false,
        status: STALE_TAB_LIFECYCLE_STATUS,
      }));
      return;
    }
    const currentSnapshot = snapshotRef.current ?? snapshot;
    if (currentSnapshot) {
      applySnapshot({ ...currentSnapshot, state });
    }
    setBuckets([]);
    clearBrowserSelection();
    setPage({
      rows: [],
      isTruncated: false,
      loading: false,
      status: "Choose a connection.",
      fullyLoaded: false,
    });
  }

  async function closeTab(tabToClose: BrowseTabState): Promise<void> {
    const activeBeforeClose = latestActiveTab();
    const closingActiveTab = activeBeforeClose?.id === tabToClose.id;
    const source = closingActiveTab ? connectionSelectionSourceFromTab(tabToClose) : undefined;
    invalidateBucketListRequest();
    let state: AppState;
    try {
      state = await api.closeTab(tabToClose.id);
    } catch (error) {
      setPage((current) => ({
        ...current,
        status: `Close tab failed: ${userActionErrorMessage(error)}`,
      }));
      return;
    }
    const activeAfterClose = latestActiveTab();
    const staleCloseResponse = closingActiveTab
      ? Boolean(source && !isActiveConnectionSelectionSource(activeAfterClose, source))
      : activeAfterClose?.id !== activeBeforeClose?.id;
    if (staleCloseResponse) {
      setPage((current) => ({
        ...current,
        loading: false,
        status: STALE_TAB_LIFECYCLE_STATUS,
      }));
      return;
    }
    const currentSnapshot = snapshotRef.current ?? snapshot;
    if (currentSnapshot) {
      applySnapshot({ ...currentSnapshot, state });
    }
    setContextMenu(undefined);
    setBucketContextMenu(undefined);
    if (!closingActiveTab) {
      return;
    }
    clearInspectorDetails();
    setPreview(undefined);
    setSelectedIndexAnchor(undefined);
    setFocusedRowId(undefined);
    const next = state.tabs.find((item) => item.id === state.activeTabId);
    if (next?.connectionId) {
      void loadBuckets(next.connectionId, { source: connectionDialogSourceFromTab(next) });
    } else {
      setBuckets([]);
    }
    if (next?.connectionId && next.bucket) {
      await refreshPrefix(next);
      return;
    }
    setPage({
      rows: [],
      isTruncated: false,
      loading: false,
      status: shellStatusForTab(next),
      fullyLoaded: false,
    });
  }

  async function closeActiveTab(): Promise<void> {
    const tab = activeTabValue;
    if (!tab) {
      return;
    }
    await closeTab(tab);
  }

  function closeTabFromAuxClick(tabToClose: BrowseTabState, event: React.MouseEvent): void {
    if (event.button !== 1) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    void closeTab(tabToClose);
  }

  async function toggleInspector(): Promise<void> {
    if (!snapshot) {
      return;
    }
    await setInspectorOpen(!snapshot.state.layout.inspectorOpen);
  }

  async function setInspectorOpen(inspectorOpen: boolean): Promise<void> {
    if (!snapshot || snapshot.state.layout.inspectorOpen === inspectorOpen) {
      return;
    }
    try {
      const state = await api.setLayout({
        ...snapshot.state.layout,
        inspectorOpen,
      });
      applyLayoutState(state);
    } catch (error) {
      setPage((current) => ({
        ...current,
        status: `Inspector layout update failed: ${userActionErrorMessage(error)}`,
      }));
    }
  }

  async function setDiagnosticsOpen(diagnosticsOpen: boolean): Promise<void> {
    if (!snapshot) {
      return;
    }
    try {
      const state = await api.setLayout({ ...snapshot.state.layout, diagnosticsOpen });
      applyLayoutState(state);
    } catch (error) {
      setPage((current) => ({
        ...current,
        status: `${diagnosticsOpen ? "Open" : "Close"} diagnostics failed: ${userActionErrorMessage(error)}`,
      }));
    }
  }

  async function toggleTransferDrawer(): Promise<void> {
    if (!snapshot) {
      return;
    }
    try {
      const state = await api.setLayout({
        ...snapshot.state.layout,
        transferDrawerOpen: !snapshot.state.layout.transferDrawerOpen,
      });
      applyLayoutState(state);
    } catch (error) {
      setPage((current) => ({
        ...current,
        status: `Transfer drawer layout update failed: ${userActionErrorMessage(error)}`,
      }));
    }
  }

  async function activateTab(tab: BrowseTabState): Promise<void> {
    const source = connectionSelectionSourceFromTab(activeTabValue);
    const requestId = beginTabActivationRequest();
    invalidateBucketListRequest();
    let state: AppState;
    try {
      state = await api.updateTab(tab);
    } catch (error) {
      setPage((current) => ({
        ...current,
        status: `Activate tab failed: ${userActionErrorMessage(error)}`,
      }));
      return;
    }
    if (!isCurrentTabActivationRequest(requestId)) {
      return;
    }
    if (
      (source && !isActiveConnectionSelectionSource(latestActiveTab(), source)) ||
      !isTabActivationTargetInState(state, tab)
    ) {
      setPage((current) => ({
        ...current,
        loading: false,
        status: STALE_TAB_ACTIVATION_STATUS,
      }));
      return;
    }
    const currentSnapshot = snapshotRef.current ?? snapshot;
    if (currentSnapshot) {
      applySnapshot({ ...currentSnapshot, state });
    }
    clearInspectorDetails();
    setPreview(undefined);
    setSelectedIndexAnchor(undefined);
    setFocusedRowId(undefined);
    setContextMenu(undefined);
    setBucketContextMenu(undefined);
    if (tab.connectionId) {
      void loadBuckets(tab.connectionId, {
        source: { tabId: tab.id, connectionId: tab.connectionId },
      });
    } else {
      setBuckets([]);
    }
    if (tab.connectionId && tab.bucket) {
      await refreshPrefix(tab, {
        source: dialogSourceFromTab(tab),
        staleStatus: STALE_TAB_ACTIVATION_STATUS,
      });
      return;
    }
    setPage({
      rows: [],
      isTruncated: false,
      loading: false,
      status: shellStatusForTab(tab),
      fullyLoaded: false,
    });
  }

  async function refreshPrefix(
    tab: BrowseTabState,
    options: RegionRetryOptions = {},
  ): Promise<void> {
    if (!tab.connectionId || !tab.bucket) {
      return;
    }
    const refreshOptions: RegionRetryOptions = {
      ...options,
      source: options.source ?? dialogSourceFromTab(tab),
    };
    invalidateDirectJumpRequest();
    const cancelState = beginPageListRequest("refresh");
    if (showStalePrefixRefreshStatus(refreshOptions)) {
      finishPageListRequest(cancelState);
      return;
    }
    setPage((current) => ({
      ...current,
      loading: true,
      status: "Loading prefix.",
    }));
    try {
      const result = await api.listPrefix({
        connectionId: tab.connectionId,
        bucket: tab.bucket,
        prefix: tab.prefix,
        requestId: cancelState.requestId,
      });
      if (!isCurrentPageListRequest(cancelState)) {
        return;
      }
      if (showStalePrefixRefreshStatus(refreshOptions)) {
        return;
      }
      if (cancelState.canceled) {
        setCanceledPageList(cancelState);
        return;
      }
      const reachedCeiling = isRowSoftCeilingReached(result.rows.length, result.isTruncated);
      setPage({
        rows: result.rows,
        continuationToken: result.continuationToken,
        isTruncated: result.isTruncated,
        loading: false,
        status: reachedCeiling
          ? `Loaded ${result.rows.length.toLocaleString()} rows; row soft ceiling reached.`
          : result.statusMessage,
        fullyLoaded: !result.isTruncated,
      });
      updateVisibleBucketStatus(tab.bucket, "verified");
      if (reachedCeiling) {
        openRowSoftCeilingDialog(result.rows.length);
      }
      const nextTab = { ...tab, loaded: true, selectedKeys: [], selectedRowIds: [] };
      if (!isCurrentPageListRequest(cancelState)) {
        return;
      }
      if (showStalePrefixRefreshStatus(refreshOptions)) {
        return;
      }
      let state: AppState;
      try {
        state = await api.updateTab(nextTab);
      } catch (error) {
        if (!isCurrentPageListRequest(cancelState)) {
          return;
        }
        setPage((current) => ({
          ...current,
          loading: false,
          status: `Prefix state update failed: ${userActionErrorMessage(error)}`,
        }));
        return;
      }
      if (!isCurrentPageListRequest(cancelState)) {
        return;
      }
      if (
        showStalePrefixRefreshStatus(refreshOptions) ||
        (refreshOptions.source && !isActiveDialogSourceInState(state, refreshOptions.source))
      ) {
        return;
      }
      const currentSnapshot = snapshotRef.current ?? snapshot;
      if (currentSnapshot) {
        applySnapshot({ ...currentSnapshot, state });
      }
    } catch (error) {
      if (!isCurrentPageListRequest(cancelState)) {
        return;
      }
      if (showStalePrefixRefreshStatus(refreshOptions)) {
        return;
      }
      if (cancelState.canceled) {
        setCanceledPageList(cancelState);
        return;
      }
      if (
        promptForRegionAdoption(error, tab, {
          regionAdoptionAttempted: refreshOptions.regionAdoptionAttempted,
        })
      ) {
        return;
      }
      const normalized = normalizedProviderError(error);
      updateVisibleBucketStatus(tab.bucket, "error", normalized);
      setPage((current) => ({
        ...current,
        loading: false,
        status:
          normalized?.message ?? (error instanceof Error ? error.message : "Prefix load failed."),
      }));
    } finally {
      finishPageListRequest(cancelState);
    }
  }

  function promptForRegionAdoption(
    error: unknown,
    retryTab: BrowseTabState,
    options: { bucket?: string; retryPath?: string; regionAdoptionAttempted?: boolean } = {},
  ): boolean {
    const normalized = normalizedProviderError(error);
    const bucket = options.bucket ?? retryTab.bucket;
    if (
      options.regionAdoptionAttempted ||
      normalized?.category !== "region-mismatch" ||
      !normalized.correctRegion ||
      !retryTab.connectionId ||
      !bucket
    ) {
      return false;
    }
    const connectionForTab = snapshot?.config.connections.find(
      (item) => item.id === retryTab.connectionId,
    );
    if (!shouldOfferRegionAdoption(connectionForTab, bucket, normalized.correctRegion)) {
      return false;
    }
    setPage((current) => ({
      ...current,
      loading: false,
      status: normalized.message,
    }));
    setDialog({
      kind: "region-mismatch",
      connectionId: retryTab.connectionId,
      bucket,
      currentRegion: connectionForTab?.bucketRegions[bucket] ?? connectionForTab?.region,
      correctRegion: normalized.correctRegion,
      retryTab,
      retryPath: options.retryPath,
    });
    return true;
  }

  async function prefetchNextPage(): Promise<void> {
    const tab = activeTabValue;
    if (!tab?.connectionId || !tab.bucket || !page.continuationToken || page.loading) {
      return;
    }
    const prefetchOptions: RegionRetryOptions = {
      source: dialogSourceFromTab(tab),
    };
    if (prefetchContinuationRef.current === page.continuationToken) {
      return;
    }
    if (isRowSoftCeilingReached(page.rows.length, page.isTruncated)) {
      openRowSoftCeilingDialog(page.rows.length);
      return;
    }
    prefetchContinuationRef.current = page.continuationToken;
    const cancelState = beginPageListRequest("prefetch");
    if (showStalePrefixRefreshStatus(prefetchOptions)) {
      finishPageListRequest(cancelState);
      return;
    }
    setPage((current) => ({ ...current, loading: true, status: "Loading next page." }));
    try {
      const result = await api.listPrefix({
        connectionId: tab.connectionId,
        bucket: tab.bucket,
        prefix: tab.prefix,
        continuationToken: page.continuationToken,
        requestId: cancelState.requestId,
      });
      if (!isCurrentPageListRequest(cancelState)) {
        return;
      }
      if (showStalePrefixRefreshStatus(prefetchOptions)) {
        return;
      }
      if (cancelState.canceled) {
        setCanceledPageList(cancelState);
        return;
      }
      const rows = mergeRows(page.rows, result.rows);
      const reachedCeiling = isRowSoftCeilingReached(rows.length, result.isTruncated);
      setPage({
        rows,
        continuationToken: result.continuationToken,
        isTruncated: result.isTruncated,
        loading: false,
        status: reachedCeiling
          ? `Loaded ${rows.length.toLocaleString()} rows; row soft ceiling reached.`
          : result.statusMessage,
        fullyLoaded: !result.isTruncated,
      });
      updateVisibleBucketStatus(tab.bucket, "verified");
      if (reachedCeiling) {
        openRowSoftCeilingDialog(rows.length);
      }
    } catch (error) {
      if (!isCurrentPageListRequest(cancelState)) {
        return;
      }
      if (showStalePrefixRefreshStatus(prefetchOptions)) {
        return;
      }
      if (cancelState.canceled) {
        setCanceledPageList(cancelState);
        return;
      }
      const normalized = normalizedProviderError(error);
      updateVisibleBucketStatus(tab.bucket, "error", normalized);
      setPage((current) => ({
        ...current,
        loading: false,
        status:
          normalized?.message ??
          (error instanceof Error ? error.message : "Next page load failed."),
      }));
    } finally {
      prefetchContinuationRef.current = undefined;
      finishPageListRequest(cancelState);
    }
  }

  function cancelPageListRequest(): void {
    const cancelState = pageListCancelRef.current;
    if (!cancelState) {
      return;
    }
    cancelState.canceled = true;
    const statusLabel =
      cancelState.kind === "prefetch" ? "Cancel next page load" : "Cancel prefix load";
    void cancelListPrefixRequest(cancelState.requestId, statusLabel);
    setPageListRequest((current) => (current ? { ...current, canceling: true } : current));
    setPage((current) => ({
      ...current,
      status:
        cancelState.kind === "prefetch" ? "Canceling next page load." : "Canceling prefix load.",
    }));
  }

  function setCanceledPageList(cancelState: PageListCancelState): void {
    setPage((current) => ({
      ...current,
      loading: false,
      status:
        cancelState.kind === "prefetch" ? "Next page load canceled." : "Prefix load canceled.",
    }));
  }

  function finishPageListRequest(cancelState: PageListCancelState): void {
    if (pageListCancelRef.current === cancelState) {
      pageListCancelRef.current = undefined;
      setPageListRequest(undefined);
    }
  }

  async function loadAllRows(source: DialogSource): Promise<boolean> {
    if (!isActiveDialogSource(latestActiveTab(), source)) {
      showStaleLoadAllStatus();
      return false;
    }
    if (!page.continuationToken || page.loading) {
      return !page.isTruncated;
    }
    let rows = page.rows;
    let continuationToken: string | undefined = page.continuationToken;
    let isTruncated = page.isTruncated;
    let status = page.status;
    const cancelState: LoadAllCancelState = {
      canceled: false,
      rowsLoaded: rows.length,
    };
    loadAllCancelRef.current = cancelState;
    setPage((current) => ({ ...current, loading: true, status: "Loading all rows." }));
    try {
      while (continuationToken) {
        if (!isCurrentLoadAllRequest(cancelState)) {
          return false;
        }
        if (cancelState.canceled) {
          setCanceledLoadAllPage(rows, continuationToken, isTruncated);
          return false;
        }
        if (isRowSoftCeilingReached(rows.length, isTruncated)) {
          setPage({
            rows,
            continuationToken,
            isTruncated,
            loading: false,
            status: `Loaded ${rows.length.toLocaleString()} rows; row soft ceiling reached.`,
            fullyLoaded: !isTruncated,
          });
          openRowSoftCeilingDialog(rows.length);
          return false;
        }
        const requestId = nextRequestId("load-all");
        cancelState.requestId = requestId;
        cancelState.rowsLoaded = rows.length;
        setLoadAllRequest({ requestId, loadedCount: rows.length, canceling: false });
        const result = await api.listPrefix({
          connectionId: source.connectionId,
          bucket: source.bucket,
          prefix: source.prefix,
          continuationToken,
          requestId,
        });
        if (!isCurrentLoadAllRequest(cancelState)) {
          return false;
        }
        if (!isActiveDialogSource(latestActiveTab(), source)) {
          showStaleLoadAllStatus();
          return false;
        }
        if (cancelState.canceled) {
          setCanceledLoadAllPage(rows, continuationToken, isTruncated);
          return false;
        }
        rows = mergeRows(rows, result.rows);
        continuationToken = result.continuationToken;
        isTruncated = result.isTruncated;
        status = result.statusMessage;
        updateVisibleBucketStatus(source.bucket, "verified");
        if (isRowSoftCeilingReached(rows.length, isTruncated)) {
          setPage({
            rows,
            continuationToken,
            isTruncated,
            loading: false,
            status: `Loaded ${rows.length.toLocaleString()} rows; row soft ceiling reached.`,
            fullyLoaded: !isTruncated,
          });
          openRowSoftCeilingDialog(rows.length);
          return false;
        }
        setPage({
          rows,
          continuationToken,
          isTruncated,
          loading: Boolean(continuationToken),
          status: continuationToken
            ? `Loading all rows (${rows.length.toLocaleString()} loaded).`
            : result.statusMessage,
          fullyLoaded: !result.isTruncated,
        });
      }
      return true;
    } catch (error) {
      if (!isCurrentLoadAllRequest(cancelState)) {
        return false;
      }
      if (cancelState.canceled) {
        setCanceledLoadAllPage(rows, continuationToken, isTruncated);
        return false;
      }
      if (!isActiveDialogSource(latestActiveTab(), source)) {
        showStaleLoadAllStatus();
        return false;
      }
      const normalized = normalizedProviderError(error);
      updateVisibleBucketStatus(source.bucket, "error", normalized);
      setPage({
        rows,
        continuationToken,
        isTruncated,
        loading: false,
        status:
          normalized?.message ??
          (error instanceof Error ? error.message : status || "Load all failed."),
        fullyLoaded: !isTruncated,
      });
      return false;
    } finally {
      if (loadAllCancelRef.current === cancelState) {
        loadAllCancelRef.current = undefined;
        setLoadAllRequest(undefined);
      }
    }
  }

  function nextRequestId(reason: string): string {
    requestSequenceRef.current += 1;
    return `${reason}-${requestSequenceRef.current}`;
  }

  function beginDirectJumpRequest(): number {
    invalidateTabActivationRequest();
    invalidatePageListRequest();
    invalidateLoadAllRequest();
    directJumpRequestRef.current += 1;
    invalidateObjectDetailsLoad();
    return directJumpRequestRef.current;
  }

  function invalidateDirectJumpRequest(): void {
    directJumpRequestRef.current += 1;
  }

  function isCurrentDirectJumpRequest(requestId: number): boolean {
    return directJumpRequestRef.current === requestId;
  }

  function beginPageListRequest(kind: PageListCancelState["kind"]): PageListCancelState {
    invalidateTabActivationRequest();
    invalidateLoadAllRequest();
    const requestId = nextRequestId(kind === "prefetch" ? "prefetch" : "prefix");
    const cancelState: PageListCancelState = { requestId, kind, canceled: false };
    pageListCancelRef.current = cancelState;
    setPageListRequest({ requestId, kind, canceling: false });
    return cancelState;
  }

  function invalidatePageListRequest(): void {
    pageListCancelRef.current = undefined;
    prefetchContinuationRef.current = undefined;
    setPageListRequest(undefined);
  }

  function isCurrentPageListRequest(cancelState: PageListCancelState): boolean {
    return pageListCancelRef.current === cancelState;
  }

  function invalidateLoadAllRequest(): void {
    loadAllCancelRef.current = undefined;
    setLoadAllRequest(undefined);
  }

  function isCurrentLoadAllRequest(cancelState: LoadAllCancelState): boolean {
    return loadAllCancelRef.current === cancelState;
  }

  function beginBucketListRequest(): number {
    bucketListRequestRef.current += 1;
    return bucketListRequestRef.current;
  }

  function invalidateBucketListRequest(): void {
    bucketListRequestRef.current += 1;
    setBucketListNotice(undefined);
  }

  function isCurrentBucketListRequest(requestId: number): boolean {
    return bucketListRequestRef.current === requestId;
  }

  function beginTabActivationRequest(): number {
    tabActivationRequestRef.current += 1;
    return tabActivationRequestRef.current;
  }

  function invalidateTabActivationRequest(): void {
    tabActivationRequestRef.current += 1;
  }

  function isCurrentTabActivationRequest(requestId: number): boolean {
    return tabActivationRequestRef.current === requestId;
  }

  function showStalePrefixRefreshStatus(options: RegionRetryOptions): boolean {
    if (!options.source || isActiveDialogSource(latestActiveTab(), options.source)) {
      return false;
    }
    setPage((current) => ({
      ...current,
      loading: false,
      status: options.staleStatus ?? "Prefix context changed. Refresh again to continue.",
    }));
    return true;
  }

  function beginObjectDetailsLoad(): number {
    objectDetailsRequestRef.current += 1;
    setInspector(undefined);
    return objectDetailsRequestRef.current;
  }

  function invalidateObjectDetailsLoad(): void {
    objectDetailsRequestRef.current += 1;
  }

  function clearInspectorDetails(): void {
    invalidateObjectDetailsLoad();
    setInspector(undefined);
  }

  function isCurrentObjectDetailsLoad(requestId: number): boolean {
    return objectDetailsRequestRef.current === requestId;
  }

  function cancelLoadAllRows(): void {
    const cancelState = loadAllCancelRef.current;
    if (!cancelState) {
      return;
    }
    cancelState.canceled = true;
    if (cancelState.requestId) {
      void cancelListPrefixRequest(cancelState.requestId, "Cancel load all");
    }
    setLoadAllRequest((current) => (current ? { ...current, canceling: true } : current));
    setPage((current) => ({ ...current, status: "Canceling load all." }));
  }

  async function cancelListPrefixRequest(requestId: string, label: string): Promise<void> {
    try {
      await api.cancelListPrefixRequest(requestId);
    } catch (error) {
      setPage((current) => ({
        ...current,
        status: `${label} failed: ${userActionErrorMessage(error)}`,
      }));
    }
  }

  function setCanceledLoadAllPage(
    rows: ObjectRow[],
    continuationToken: string | undefined,
    isTruncated: boolean,
  ): void {
    setPage({
      rows,
      continuationToken,
      isTruncated,
      loading: false,
      status: `Load all canceled after ${rows.length.toLocaleString()} loaded.`,
      fullyLoaded: !isTruncated,
    });
  }

  function showStaleLoadAllStatus(): void {
    setPage((current) => ({
      ...current,
      loading: false,
      status: STALE_LOAD_ALL_STATUS,
    }));
  }

  function isRowSoftCeilingReached(
    loadedCount: number,
    isTruncated: boolean,
    ceiling = snapshot?.config.rowSoftCeiling ?? Number.POSITIVE_INFINITY,
  ): boolean {
    return isTruncated && loadedCount >= ceiling;
  }

  function openRowSoftCeilingDialog(
    loadedCount: number,
    ceiling = snapshot?.config.rowSoftCeiling ?? loadedCount,
  ): void {
    setDialog({
      kind: "row-ceiling",
      loadedCount,
      ceiling,
      nextCeiling: suggestedRowSoftCeiling(loadedCount, ceiling),
    });
  }

  async function confirmRowSoftCeiling(): Promise<void> {
    if (dialog.kind !== "row-ceiling" || !isValidRowSoftCeiling(dialog)) {
      return;
    }
    let next: RendererSnapshot;
    try {
      next = await api.setRowSoftCeiling(Math.floor(dialog.nextCeiling));
    } catch (error) {
      setPage((current) => ({
        ...current,
        status: `Row soft ceiling save failed: ${userActionErrorMessage(error)}`,
      }));
      return;
    }
    applyRowSoftCeilingSnapshot(next);
    setDialog({ kind: "none" });
    setPage((current) => ({
      ...current,
      status: `Row soft ceiling raised to ${Math.floor(dialog.nextCeiling).toLocaleString()} rows.`,
    }));
  }

  function requestLoadAll(reason: "filter" | "manual" | "sort" = "manual"): void {
    const source = dialogSourceFromTab(activeTabValue);
    if (!source || !page.isTruncated) {
      return;
    }
    setDialog({
      kind: "load-all",
      source,
      reason,
      estimate: estimateLoadAll(page.rows.length, page.isTruncated),
      filterText: activeTabValue?.filterText ?? "",
      loadedCount: page.rows.length,
    });
  }

  async function confirmLoadAll(): Promise<void> {
    if (dialog.kind !== "load-all") {
      return;
    }
    const intent = dialog;
    setDialog({ kind: "none" });
    if (!isActiveDialogSource(latestActiveTab(), intent.source)) {
      showStaleLoadAllStatus();
      return;
    }
    const loaded = await loadAllRows(intent.source);
    if (loaded && intent.sort) {
      if (!isActiveDialogSource(latestActiveTab(), intent.source)) {
        showStaleLoadAllStatus();
        return;
      }
      await updateViewState({ sort: { ...intent.sort, complete: true } }, "Sort update failed");
    }
  }

  async function requestSort(column: ObjectTableSortColumn): Promise<void> {
    const tab = activeTabValue;
    const active = tab?.sort?.column === column;
    const direction: SortDirection = active && tab?.sort?.direction === "asc" ? "desc" : "asc";
    if (page.isTruncated && !page.fullyLoaded) {
      const source = dialogSourceFromTab(tab);
      if (!source) {
        return;
      }
      setDialog({
        kind: "load-all",
        source,
        reason: "sort",
        estimate: estimateLoadAll(page.rows.length, page.isTruncated),
        filterText: tab?.filterText ?? "",
        loadedCount: page.rows.length,
        sort: { column, direction },
      });
      return;
    }
    await updateViewState(
      { sort: { column, direction, complete: page.fullyLoaded } },
      "Sort update failed",
    );
  }

  async function updateFilterText(filterText: string): Promise<void> {
    await updateViewState({ filterText }, "Filter update failed");
  }

  async function updateViewState(
    patch: Partial<BrowseTabState>,
    failureLabel: string,
  ): Promise<boolean> {
    const source = connectionSelectionSourceFromTab(activeTabValue);
    try {
      return await updateActiveTab(patch, source ? { source } : {});
    } catch (error) {
      if (source && !isActiveConnectionSelectionSource(latestActiveTab(), source)) {
        setPage((current) => ({
          ...current,
          loading: false,
          status: STALE_VIEW_STATE_STATUS,
        }));
        return false;
      }
      setPage((current) => ({
        ...current,
        status: `${failureLabel}: ${userActionErrorMessage(error)}`,
      }));
      return false;
    }
  }

  async function updateNavigationState(
    source: DialogSource,
    target: BrowseTabState,
    failureLabel: string,
  ): Promise<boolean> {
    const targetSource = dialogSourceFromTab(target);
    if (!targetSource) {
      return false;
    }
    let state: AppState;
    try {
      state = await api.updateTab(target);
    } catch (error) {
      if (!isActiveDialogSource(latestActiveTab(), source)) {
        showStalePrefixNavigationStatus();
        return false;
      }
      setPage((current) => ({
        ...current,
        status: `${failureLabel}: ${userActionErrorMessage(error)}`,
      }));
      return false;
    }
    if (
      !isActiveDialogSource(latestActiveTab(), source) ||
      !isActiveDialogSourceInState(state, targetSource)
    ) {
      showStalePrefixNavigationStatus();
      return false;
    }
    const currentSnapshot = snapshotRef.current ?? snapshot;
    if (currentSnapshot) {
      applySnapshot({ ...currentSnapshot, state });
    }
    return true;
  }

  async function selectConnection(connectionId: ConnectionId): Promise<void> {
    const currentTab = activeTabValue ?? createDefaultTab();
    const source = connectionSelectionSourceFromTab(activeTabValue);
    invalidateDirectJumpRequest();
    invalidatePageListRequest();
    invalidateLoadAllRequest();
    invalidateBucketListRequest();
    const nextTab = {
      ...currentTab,
      connectionId,
      bucket: undefined,
      prefix: "",
      filterText: "",
      sort: undefined,
      selectedKeys: [],
      selectedRowIds: [],
      loaded: false,
      historyBack: [],
      historyForward: [],
    };
    let state: AppState;
    try {
      state = await api.updateTab(nextTab);
    } catch (error) {
      setPage((current) => ({
        ...current,
        status: `Connection switch failed: ${userActionErrorMessage(error)}`,
      }));
      return;
    }
    if (
      source &&
      (!isActiveConnectionSelectionSource(latestActiveTab(), source) ||
        !isConnectionSelectionTargetInState(state, source, connectionId))
    ) {
      setPage((current) => ({
        ...current,
        loading: false,
        status: "Connection selection changed. Select the connection again to open it.",
      }));
      return;
    }
    const currentSnapshot = snapshotRef.current ?? snapshot;
    if (currentSnapshot) {
      applySnapshot({ ...currentSnapshot, state });
    }
    clearInspectorDetails();
    setPreview(undefined);
    setSelectedIndexAnchor(undefined);
    setFocusedRowId(undefined);
    setContextMenu(undefined);
    setBucketContextMenu(undefined);
    setBuckets([]);
    setPage({
      rows: [],
      isTruncated: false,
      loading: false,
      status: "Choose a bucket.",
      fullyLoaded: false,
    });
    await loadBuckets(connectionId, { source: { tabId: currentTab.id, connectionId } });
  }

  async function chooseBucket(bucket: string): Promise<void> {
    const source = bucketSelectionSourceFromTab(activeTabValue);
    if (!source || !activeTabValue) {
      return;
    }
    invalidateDirectJumpRequest();
    invalidatePageListRequest();
    invalidateLoadAllRequest();
    const nextTab = {
      ...activeTabValue,
      bucket,
      prefix: "",
      filterText: "",
      sort: undefined,
      selectedKeys: [],
      selectedRowIds: [],
      loaded: false,
      historyBack: [],
      historyForward: [],
    };
    let state: AppState;
    try {
      state = await api.updateTab(nextTab);
    } catch (error) {
      setPage((current) => ({
        ...current,
        status: `Bucket selection failed: ${userActionErrorMessage(error)}`,
      }));
      return;
    }
    if (
      !isActiveBucketSelectionSource(latestActiveTab(), source) ||
      !isActiveConnectionDialogSourceInState(state, source)
    ) {
      setPage((current) => ({
        ...current,
        loading: false,
        status: "Bucket selection changed. Select the bucket again to open it.",
      }));
      return;
    }
    const currentSnapshot = snapshotRef.current ?? snapshot;
    if (currentSnapshot) {
      applySnapshot({ ...currentSnapshot, state });
    }
    clearInspectorDetails();
    setPreview(undefined);
    setSelectedIndexAnchor(undefined);
    setFocusedRowId(undefined);
    setContextMenu(undefined);
    setBucketContextMenu(undefined);
    const tab = state.tabs.find((item) => item.id === source.tabId);
    if (tab?.connectionId) {
      await refreshPrefix({
        ...tab,
        bucket,
        prefix: "",
        filterText: "",
        sort: undefined,
        selectedKeys: [],
        selectedRowIds: [],
        loaded: false,
        historyBack: [],
        historyForward: [],
      });
    }
  }

  async function openBucketInNewTab(bucket: string): Promise<void> {
    const source = connectionDialogSourceFromTab(activeTabValue);
    if (!source) {
      return;
    }
    invalidateDirectJumpRequest();
    invalidatePageListRequest();
    invalidateLoadAllRequest();
    const nextTab: BrowseTabState = {
      ...createDefaultTab(),
      connectionId: source.connectionId,
      bucket,
      prefix: "",
    };
    let state: AppState;
    try {
      state = await api.updateTab(nextTab);
    } catch (error) {
      setPage((current) => ({
        ...current,
        status: `Open bucket in new tab failed: ${userActionErrorMessage(error)}`,
      }));
      return;
    }
    if (
      !isActiveConnectionDialogSource(latestActiveTab(), source) ||
      !isTabActivationTargetInState(state, nextTab)
    ) {
      setPage((current) => ({
        ...current,
        loading: false,
        status: STALE_TAB_ACTIVATION_STATUS,
      }));
      return;
    }
    const currentSnapshot = snapshotRef.current ?? snapshot;
    if (currentSnapshot) {
      applySnapshot({ ...currentSnapshot, state });
    }
    clearInspectorDetails();
    setPreview(undefined);
    setSelectedIndexAnchor(undefined);
    setFocusedRowId(undefined);
    setContextMenu(undefined);
    setBucketContextMenu(undefined);
    await refreshPrefix(nextTab);
  }

  async function navigateHistory(direction: "back" | "forward"): Promise<void> {
    const tab = activeTabValue;
    if (!tab?.connectionId || !tab.bucket) {
      return;
    }
    const source = dialogSourceFromTab(tab);
    if (!source) {
      return;
    }
    const back = tab.historyBack ?? [];
    const forward = tab.historyForward ?? [];
    const destination = direction === "back" ? back.at(-1) : forward.at(-1);
    if (!destination?.connectionId || !destination.bucket) {
      return;
    }
    const current = locationFromTab(tab);
    const nextTab: BrowseTabState = {
      ...tab,
      connectionId: destination.connectionId,
      bucket: destination.bucket,
      prefix: destination.prefix,
      sort: undefined,
      selectedKeys: [],
      selectedRowIds: [],
      loaded: false,
      historyBack:
        direction === "back" ? back.slice(0, -1) : trimNavigationHistory([...back, current]),
      historyForward:
        direction === "back" ? trimNavigationHistory([...forward, current]) : forward.slice(0, -1),
    };
    const updated = await updateNavigationState(source, nextTab, "Navigation update failed");
    if (!updated) {
      return;
    }
    clearBrowserSelection();
    if (destination.bucket !== tab.bucket) {
      await loadBucketsWithVisibleBucket(
        destination.connectionId,
        destination.bucket,
        "unverified",
        {
          source: { tabId: source.tabId, connectionId: destination.connectionId },
        },
      );
    }
    await refreshPrefix(nextTab, {
      source: dialogSourceFromTab(nextTab),
      staleStatus: STALE_PREFIX_NAVIGATION_STATUS,
    });
  }

  async function navigateUp(): Promise<void> {
    const tab = activeTabValue;
    if (!tab?.connectionId || !tab.bucket || !tab.prefix) {
      return;
    }
    const source = dialogSourceFromTab(tab);
    if (!source) {
      return;
    }
    const destination = {
      connectionId: tab.connectionId,
      bucket: tab.bucket,
      prefix: parentPrefixFor(tab.prefix),
    };
    const nextTab = {
      ...tab,
      prefix: destination.prefix,
      sort: undefined,
      selectedKeys: [],
      selectedRowIds: [],
      loaded: false,
      ...historyForDestination(tab, destination),
    };
    const updated = await updateNavigationState(source, nextTab, "Navigation update failed");
    if (!updated) {
      return;
    }
    clearBrowserSelection();
    await refreshPrefix(nextTab, {
      source: dialogSourceFromTab(nextTab),
      staleStatus: STALE_PREFIX_NAVIGATION_STATUS,
    });
  }

  async function jumpPath(path: string): Promise<void> {
    const tab = activeTabValue;
    if (!tab?.connectionId || !tab.bucket) {
      return;
    }
    await jumpPathFromTab(tab, path);
  }

  async function jumpPathFromTab(
    tab: BrowseTabState,
    path: string,
    options: RegionRetryOptions = {},
  ): Promise<void> {
    if (!tab.connectionId || !tab.bucket) {
      return;
    }
    const source = dialogSourceFromTab(tab);
    if (!source) {
      return;
    }
    const requestId = beginDirectJumpRequest();
    setPage((current) => ({
      ...current,
      loading: true,
      status: "Resolving path.",
    }));
    let result: Awaited<ReturnType<BuckyApi["directJump"]>>;
    try {
      result = await api.directJump(tab.connectionId, tab.bucket, path);
    } catch (error) {
      if (!isCurrentDirectJumpRequest(requestId)) {
        return;
      }
      if (!isActiveDialogSource(latestActiveTab(), source)) {
        showStaleDirectJumpStatus();
        return;
      }
      if (
        promptForRegionAdoption(error, tab, {
          bucket: directJumpBucketForPath(tab.bucket, path),
          retryPath: path,
          regionAdoptionAttempted: options.regionAdoptionAttempted,
        })
      ) {
        return;
      }
      const normalized = normalizedProviderError(error);
      const failedBucket = directJumpBucketForPath(tab.bucket, path) || tab.bucket;
      updateVisibleBucketStatus(failedBucket, "error", normalized);
      setPage((current) => ({
        ...current,
        loading: false,
        status:
          normalized?.message ?? (error instanceof Error ? error.message : "Path jump failed."),
      }));
      return;
    }
    if (!isCurrentDirectJumpRequest(requestId)) {
      return;
    }
    if (!isActiveDialogSource(latestActiveTab(), source)) {
      showStaleDirectJumpStatus();
      return;
    }
    if (result.bucket !== tab.bucket) {
      await loadBucketsWithVisibleBucket(tab.connectionId, result.bucket, "unverified", {
        source: { tabId: source.tabId, connectionId: source.connectionId },
      });
      if (!isCurrentDirectJumpRequest(requestId)) {
        return;
      }
      if (!isActiveDialogSource(latestActiveTab(), source)) {
        showStaleDirectJumpStatus();
        return;
      }
    }
    const destination = {
      connectionId: tab.connectionId,
      bucket: result.bucket,
      prefix: result.prefix,
    };
    const selectedRow =
      result.selectedKey && result.rows
        ? result.rows.rows.find((row) => row.key === result.selectedKey && row.type !== "prefix")
        : undefined;
    const targetSource: DialogSource = {
      tabId: source.tabId,
      connectionId: source.connectionId,
      bucket: result.bucket,
      prefix: result.prefix,
    };
    const nextTab = {
      ...tab,
      bucket: result.bucket,
      prefix: result.prefix,
      sort: undefined,
      selectedKeys: result.selectedKey ? [result.selectedKey] : [],
      selectedRowIds: selectedRow ? [selectedRow.id] : [],
      loaded: true,
      ...historyForDestination(tab, destination),
    };
    let state: AppState;
    try {
      state = await api.updateTab(nextTab);
    } catch (error) {
      if (!isCurrentDirectJumpRequest(requestId)) {
        return;
      }
      if (!isActiveDialogSource(latestActiveTab(), source)) {
        showStaleDirectJumpStatus();
        return;
      }
      setPage((current) => ({
        ...current,
        loading: false,
        status: `Path update failed: ${userActionErrorMessage(error)}`,
      }));
      return;
    }
    if (!isCurrentDirectJumpRequest(requestId)) {
      return;
    }
    if (
      !isActiveDialogSource(latestActiveTab(), source) ||
      !isActiveDialogSourceInState(state, targetSource)
    ) {
      showStaleDirectJumpStatus();
      return;
    }
    const currentSnapshot = snapshotRef.current ?? snapshot;
    if (currentSnapshot) {
      applySnapshot({ ...currentSnapshot, state });
    }
    updateVisibleBucketStatus(result.bucket, "verified");
    if (result.rows) {
      const reachedCeiling = isRowSoftCeilingReached(
        result.rows.rows.length,
        result.rows.isTruncated,
      );
      setPage({
        rows: result.rows.rows,
        continuationToken: result.rows.continuationToken,
        isTruncated: result.rows.isTruncated,
        loading: false,
        status: reachedCeiling
          ? `Loaded ${result.rows.rows.length.toLocaleString()} rows; row soft ceiling reached.`
          : result.rows.statusMessage,
        fullyLoaded: !result.rows.isTruncated,
      });
      if (reachedCeiling) {
        openRowSoftCeilingDialog(result.rows.rows.length);
      }
    } else {
      setPage((current) => ({
        ...current,
        loading: false,
        status: "Path resolved.",
      }));
    }
    if (result.selectedKey) {
      setFocusedRowId(selectedRow?.id);
      setPreview(undefined);
      await loadObjectDetailsForLocation(
        tab.connectionId,
        result.bucket,
        result.selectedKey,
        false,
        targetSource,
      );
    } else {
      setFocusedRowId(undefined);
      clearInspectorDetails();
      setPreview(undefined);
    }
  }

  function showStaleDirectJumpStatus(): void {
    setPage((current) => ({
      ...current,
      loading: false,
      status: STALE_DIRECT_JUMP_STATUS,
    }));
  }

  function selectedRowIdsForTab(tab: BrowseTabState): string[] {
    const selectedRowIds = tab.selectedRowIds ?? [];
    if (selectedRowIds.length > 0) {
      return selectedRowIds;
    }
    const selectedKeys = new Set(tab.selectedKeys);
    return page.rows.filter((row) => selectedKeys.has(row.key)).map((row) => row.id);
  }

  function uniqueStrings(values: string[]): string[] {
    return [...new Set(values)];
  }

  function selectedRowsForIds(rowIds: string[]): ObjectRow[] {
    const rowsById = new Map(page.rows.map((row) => [row.id, row]));
    return rowIds.flatMap((id) => {
      const row = rowsById.get(id);
      return row ? [row] : [];
    });
  }

  async function applySelectedRowsByIds(rowIds: string[]): Promise<boolean> {
    const ids = uniqueStrings(rowIds);
    const nextSelection = selectedRowsForIds(ids);
    const updated = await updateViewState(
      {
        selectedKeys: uniqueStrings(nextSelection.map((row) => row.key)),
        selectedRowIds: ids.filter((id) => nextSelection.some((row) => row.id === id)),
      },
      "Selection update failed",
    );
    if (!updated) {
      return false;
    }
    const singleSelection = nextSelection.length === 1 ? nextSelection[0] : undefined;
    if (singleSelection && singleSelection.type !== "prefix") {
      void loadInspector(singleSelection.key);
    } else {
      clearInspectorDetails();
      setPreview(undefined);
    }
    return true;
  }

  async function applySelectedRows(rows: ObjectRow[]): Promise<boolean> {
    return applySelectedRowsByIds(rows.map((row) => row.id));
  }

  async function selectRow(row: ObjectRow, index: number, event: React.MouseEvent): Promise<void> {
    const tab = activeTabValue;
    if (!tab) {
      return;
    }
    setFocusedRowId(row.id);
    const current = new Set(selectedRowIdsForTab(tab));
    if (event.shiftKey && selectedIndexAnchor !== undefined) {
      const [start, end] = [selectedIndexAnchor, index].sort((left, right) => left - right) as [
        number,
        number,
      ];
      for (const selected of visibleRows.slice(start, end + 1)) {
        current.add(selected.id);
      }
    } else if (event.ctrlKey || event.metaKey) {
      if (current.has(row.id)) {
        current.delete(row.id);
      } else {
        current.add(row.id);
      }
      setSelectedIndexAnchor(index);
    } else {
      current.clear();
      current.add(row.id);
      setSelectedIndexAnchor(index);
    }
    await applySelectedRowsByIds([...current]);
  }

  async function openRowContextMenu(
    row: ObjectRow,
    index: number,
    event: React.MouseEvent,
  ): Promise<void> {
    event.preventDefault();
    event.stopPropagation();
    await openContextMenuForRow(row, index, event.clientX || 24, event.clientY || 24);
  }

  async function openContextMenuForRow(
    row: ObjectRow,
    index: number,
    x: number,
    y: number,
  ): Promise<void> {
    const tab = activeTabValue;
    if (!tab) {
      return;
    }
    setFocusedRowId(row.id);
    setSelectedIndexAnchor(index);
    if (!selectedRowIdsForTab(tab).includes(row.id)) {
      const updated = await applySelectedRows([row]);
      if (!updated) {
        return;
      }
    }
    const source = dialogSourceFromTab(tab);
    if (!source) {
      return;
    }
    const rows = selectedRowIdsForTab(tab).includes(row.id)
      ? visibleRows.filter((visibleRow) => selectedRowIdsForTab(tab).includes(visibleRow.id))
      : [row];
    setBucketContextMenu(undefined);
    setContextMenu({ x, y, source, rows });
  }

  function openBucketContextMenu(bucket: BucketSummary, event: React.MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();
    const source = connectionDialogSourceFromTab(activeTabValue);
    if (!source) {
      return;
    }
    setContextMenu(undefined);
    setBucketContextMenu({
      x: event.clientX || 24,
      y: event.clientY || 24,
      bucket,
      source,
    });
  }

  function openBucketFromAuxClick(bucket: string, event: React.MouseEvent): void {
    if (event.button !== 1) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    void openBucketInNewTab(bucket);
  }

  async function selectAllLoaded(): Promise<void> {
    const tab = activeTabValue;
    if (!tab || visibleRows.length === 0) {
      return;
    }
    setSelectedIndexAnchor(0);
    setFocusedRowId(visibleRows[0]?.id);
    await applySelectedRows(visibleRows);
  }

  async function handleTableKeyDown(event: KeyboardEvent<HTMLDivElement>): Promise<void> {
    if (isPreviewOverlayOpen()) {
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      await clearSelectedRows();
      return;
    }
    const tab = activeTabValue;
    if (!tab || visibleRows.length === 0) {
      return;
    }
    if (event.key === "ContextMenu" || (event.shiftKey && event.key === "F10")) {
      event.preventDefault();
      const index = currentKeyboardRowIndex(tab) ?? 0;
      const row = visibleRows[index];
      if (!row) {
        return;
      }
      const bounds = tableRef.current?.getBoundingClientRect();
      await openContextMenuForRow(
        row,
        index,
        Math.round((bounds?.left ?? 0) + 24),
        Math.round((bounds?.top ?? 0) + 48),
      );
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const direction = event.key === "ArrowDown" ? 1 : -1;
      const currentIndex = currentKeyboardRowIndex(tab);
      const baseIndex = currentIndex ?? (direction > 0 ? -1 : visibleRows.length);
      const nextIndex = clampRowIndex(baseIndex + direction);
      const nextRow = visibleRows[nextIndex];
      if (!nextRow) {
        return;
      }
      setFocusedRowId(nextRow.id);
      if (event.shiftKey) {
        const anchor = validRowIndex(selectedIndexAnchor)
          ? selectedIndexAnchor
          : (currentIndex ?? nextIndex);
        const [start, end] = [anchor, nextIndex].sort((left, right) => left - right) as [
          number,
          number,
        ];
        setSelectedIndexAnchor(anchor);
        await applySelectedRows(visibleRows.slice(start, end + 1));
        return;
      }
      setSelectedIndexAnchor(nextIndex);
      await applySelectedRows([nextRow]);
      return;
    }
    if (event.key === "Enter") {
      const row = rowAtKeyboardFocus(tab);
      if (row) {
        event.preventDefault();
        await openRow(row);
      }
      return;
    }
  }

  function rowAtKeyboardFocus(tab: BrowseTabState): ObjectRow | undefined {
    const index = currentKeyboardRowIndex(tab);
    return index === undefined ? undefined : visibleRows[index];
  }

  function currentKeyboardRowIndex(tab: BrowseTabState): number | undefined {
    const focusedIndex = focusedRowId
      ? visibleRows.findIndex((row) => row.id === focusedRowId)
      : -1;
    if (focusedIndex >= 0) {
      return focusedIndex;
    }
    if (validRowIndex(selectedIndexAnchor)) {
      return selectedIndexAnchor;
    }
    const selected = new Set(selectedRowIdsForTab(tab));
    const selectedIndex = visibleRows.findIndex((row) => selected.has(row.id));
    return selectedIndex >= 0 ? selectedIndex : undefined;
  }

  function validRowIndex(index: number | undefined): index is number {
    return index !== undefined && index >= 0 && index < visibleRows.length;
  }

  function clampRowIndex(index: number): number {
    return Math.min(Math.max(index, 0), visibleRows.length - 1);
  }

  async function openRow(row: ObjectRow): Promise<void> {
    const tab = activeTabValue;
    if (!tab) {
      return;
    }
    if (row.type === "prefix") {
      const source = dialogSourceFromTab(tab);
      if (!source) {
        return;
      }
      const destination = { connectionId: tab.connectionId, bucket: tab.bucket, prefix: row.key };
      const nextTab = {
        ...tab,
        prefix: row.key,
        sort: undefined,
        selectedKeys: [],
        selectedRowIds: [],
        loaded: false,
        ...historyForDestination(tab, destination),
      };
      const updated = await updateNavigationState(source, nextTab, "Navigation update failed");
      if (!updated) {
        return;
      }
      clearBrowserSelection();
      await refreshPrefix(nextTab, {
        source: dialogSourceFromTab(nextTab),
        staleStatus: STALE_PREFIX_NAVIGATION_STATUS,
      });
    } else {
      await loadInspector(row.key, true);
    }
  }

  function showStalePrefixNavigationStatus(): void {
    setPage((current) => ({
      ...current,
      loading: false,
      status: STALE_PREFIX_NAVIGATION_STATUS,
    }));
  }

  async function loadInspector(key: string, includeTags = false): Promise<void> {
    const tab = activeTabValue;
    if (!tab?.connectionId || !tab.bucket) {
      return;
    }
    await loadObjectDetailsForLocation(tab.connectionId, tab.bucket, key, includeTags);
  }

  async function loadObjectDetailsForLocation(
    connectionId: ConnectionId,
    bucket: string,
    key: string,
    includeTags = false,
    expectedSource?: DialogSource,
  ): Promise<HeadObjectDetails | undefined> {
    const requestId = beginObjectDetailsLoad();
    try {
      const details = await api.headObject(connectionId, bucket, key, includeTags);
      if (!isCurrentObjectDetailsLoad(requestId)) {
        return undefined;
      }
      if (expectedSource && !isActiveDialogSource(latestActiveTab(), expectedSource)) {
        return undefined;
      }
      setInspector(details);
      updateVisibleBucketStatus(bucket, "verified");
      return details;
    } catch (error) {
      if (
        isCurrentObjectDetailsLoad(requestId) &&
        (!expectedSource || isActiveDialogSource(latestActiveTab(), expectedSource))
      ) {
        const normalized = normalizedProviderError(error);
        if (normalized && objectDetailsErrorMarksBucketError(normalized)) {
          updateVisibleBucketStatus(bucket, "error", normalized);
        }
        showObjectDetailsError(error);
      }
      return undefined;
    }
  }

  function showObjectDetailsError(error: unknown): void {
    setPage((current) => ({
      ...current,
      loading: false,
      status:
        normalizedProviderError(error)?.message ??
        (error instanceof Error ? error.message : "Object details failed."),
    }));
  }

  async function previewObject(key: string): Promise<void> {
    const source = dialogSourceFromTab(activeTabValue);
    if (!source) {
      return;
    }
    const details = await loadObjectDetailsForLocation(
      source.connectionId,
      source.bucket,
      key,
      false,
      source,
    );
    if (!details) {
      if (!isActiveDialogSource(latestActiveTab(), source)) {
        setPage((current) => ({
          ...current,
          status: "Preview selection changed. Select the object again to preview it.",
        }));
      }
      return;
    }
    const previewKey = details.key;
    const requestId = nextRequestId("preview");
    const cancelState: PreviewCancelState = { requestId, key: previewKey, canceled: false };
    previewCancelRef.current = cancelState;
    setPreview(undefined);
    setPreviewRequest({ requestId, key: previewKey, canceling: false });
    try {
      const result = await api.preview({
        connectionId: source.connectionId,
        bucket: source.bucket,
        key: previewKey,
        requestId,
      });
      if (!cancelState.canceled && isActiveDialogSource(latestActiveTab(), source)) {
        setPreview(result);
      }
    } catch (error) {
      if (!cancelState.canceled && isActiveDialogSource(latestActiveTab(), source)) {
        setPreview({
          kind: "error",
          title: previewKey,
          bytesFetched: 0,
          message:
            normalizedProviderError(error)?.message ??
            (error instanceof Error ? error.message : "Preview failed."),
        });
      }
    } finally {
      if (previewCancelRef.current === cancelState) {
        previewCancelRef.current = undefined;
        setPreviewRequest(undefined);
      }
    }
  }

  function cancelPreview(): void {
    const cancelState = previewCancelRef.current;
    if (!cancelState) {
      return;
    }
    cancelState.canceled = true;
    void cancelPreviewRequest(cancelState.requestId);
    setPreviewRequest((current) => (current ? { ...current, canceling: true } : current));
    setPreview({
      kind: "error",
      title: cancelState.key,
      bytesFetched: 0,
      message: "Preview canceled.",
    });
  }

  function closePreviewOverlay(): void {
    const cancelState = previewCancelRef.current;
    if (cancelState) {
      cancelState.canceled = true;
      previewCancelRef.current = undefined;
      void cancelPreviewRequest(cancelState.requestId);
    }
    setPreviewRequest(undefined);
    setPreview(undefined);
  }

  async function cancelPreviewRequest(requestId: string): Promise<void> {
    try {
      await api.cancelPreviewRequest(requestId);
    } catch (error) {
      setPage((current) => ({
        ...current,
        status: `Cancel preview failed: ${userActionErrorMessage(error)}`,
      }));
    }
  }

  async function openTagsDialog(key: string): Promise<void> {
    const source = dialogSourceFromTab(activeTabValue);
    if (!source) {
      return;
    }
    const details = await loadObjectDetailsForLocation(
      source.connectionId,
      source.bucket,
      key,
      true,
      source,
    );
    if (!details) {
      if (!isActiveDialogSource(latestActiveTab(), source)) {
        setPage((current) => ({
          ...current,
          status: "Tag edit selection changed. Select the object again to edit tags.",
        }));
      }
      return;
    }
    setPreview(undefined);
    setDialog({
      kind: "tags",
      source,
      key: details.key,
      tags: formatKeyValueLines(details.tags ?? {}),
    });
  }

  async function openMetadataDialog(key: string): Promise<void> {
    const source = dialogSourceFromTab(activeTabValue);
    if (!source) {
      return;
    }
    const details = await loadObjectDetailsForLocation(
      source.connectionId,
      source.bucket,
      key,
      false,
      source,
    );
    if (!details) {
      if (!isActiveDialogSource(latestActiveTab(), source)) {
        setPage((current) => ({
          ...current,
          status:
            "Metadata rewrite selection changed. Select the object again to rewrite metadata.",
        }));
      }
      return;
    }
    setPreview(undefined);
    setDialog({
      kind: "metadata",
      source,
      key: details.key,
      contentType: details.contentType ?? "",
      contentDisposition: details.contentDisposition ?? "",
      contentEncoding: details.contentEncoding ?? "",
      cacheControl: details.cacheControl ?? "",
      userMetadata: formatKeyValueLines(details.metadata),
      storageClass: details.storageClass,
      original: metadataValuesFromDetails(details),
    });
  }

  async function openPresignDialog(key: string): Promise<void> {
    const source = dialogSourceFromTab(activeTabValue);
    if (!source) {
      return;
    }
    const details = await loadObjectDetailsForLocation(
      source.connectionId,
      source.bucket,
      key,
      false,
      source,
    );
    if (!details) {
      if (!isActiveDialogSource(latestActiveTab(), source)) {
        setPage((current) => ({
          ...current,
          status: "Presign selection changed. Select the object again to create a presigned URL.",
        }));
      }
      return;
    }
    setPreview(undefined);
    setDialog({
      kind: "presign",
      source,
      key: details.key,
      expires: DEFAULT_PRESIGN_SECONDS,
      filename: "",
    });
  }

  async function requestDownload(
    forceOptions = false,
    rows = selectedRows,
    source = dialogSourceFromTab(activeTabValue),
  ): Promise<void> {
    if (!source) {
      return;
    }
    const keys = rows.filter((row) => row.type !== "prefix").map((row) => row.key);
    const prefixes = rows.filter((row) => row.type === "prefix").map((row) => row.key);
    if (keys.length === 0 && prefixes.length === 0) {
      return;
    }
    const defaultDestination = snapshot?.config.defaultDownloadDirectory ?? "";
    if (defaultDestination && !snapshot?.config.alwaysAskDownloadDirectory && !forceOptions) {
      if (keys.length !== 1 || prefixes.length > 0) {
        setDialog({
          kind: "download",
          keys,
          prefixes,
          source,
          destination: defaultDestination,
          destinationKind: "directory",
          conflictPolicy: "rename",
          rememberDefault: false,
          alwaysAsk: false,
        });
        return;
      }
      const [singleKey] = keys;
      if (!singleKey) {
        return;
      }
      const targetPath = localDownloadPath(defaultDestination, singleKey);
      let targetExists = false;
      try {
        targetExists = await api.localPathExists(targetPath);
      } catch (error) {
        setDialog({
          kind: "download",
          keys,
          prefixes,
          source,
          destination: defaultDestination,
          destinationKind: "directory",
          conflictPolicy: "rename",
          rememberDefault: false,
          alwaysAsk: false,
        });
        setPage((current) => ({
          ...current,
          status: `Download target check failed: ${userActionErrorMessage(error)}`,
        }));
        return;
      }
      if (targetExists) {
        setDialog({
          kind: "download",
          keys,
          prefixes,
          source,
          destination: defaultDestination,
          destinationKind: "directory",
          conflictPolicy: "rename",
          rememberDefault: false,
          alwaysAsk: false,
        });
        return;
      }
      if (closeStaleDownloadDialog(source)) {
        return;
      }
      try {
        await api.startDownload({
          connectionId: source.connectionId,
          bucket: source.bucket,
          keys,
          prefixes,
          destination: defaultDestination,
          destinationKind: "directory",
          conflictPolicy: "ask",
        });
      } catch (error) {
        if (closeStaleDownloadDialog(source)) {
          return;
        }
        setPage((current) => ({
          ...current,
          status: `Download start failed: ${userActionErrorMessage(error)}`,
        }));
      }
      return;
    }
    setDialog({
      kind: "download",
      keys,
      prefixes,
      source,
      destination: defaultDestination,
      destinationKind: "directory",
      conflictPolicy: "rename",
      rememberDefault: !defaultDestination,
      alwaysAsk: snapshot?.config.alwaysAskDownloadDirectory ?? false,
    });
  }

  function closeStaleDownloadDialog(source: DialogSource): boolean {
    if (isActiveDialogSource(latestActiveTab(), source)) {
      return false;
    }
    setDialog((current) =>
      current.kind === "download" && isSameDialogSource(current.source, source)
        ? { kind: "none" }
        : current,
    );
    setPage((current) => ({
      ...current,
      status: STALE_DOWNLOAD_SELECTION_STATUS,
    }));
    return true;
  }

  async function chooseDownloadDestination(): Promise<void> {
    if (dialog.kind !== "download") {
      return;
    }
    const source = dialog.source;
    try {
      const destination = await api.chooseDirectory(
        dialog.destination || snapshot?.config.defaultDownloadDirectory,
      );
      if (closeStaleDownloadDialog(source)) {
        return;
      }
      if (destination) {
        setDialog((current) =>
          current.kind === "download" && isSameDialogSource(current.source, source)
            ? { ...current, destination, destinationKind: "directory" }
            : current,
        );
      }
    } catch (error) {
      if (closeStaleDownloadDialog(source)) {
        return;
      }
      setPage((current) => ({
        ...current,
        status: `Download destination selection failed: ${userActionErrorMessage(error)}`,
      }));
    }
  }

  async function chooseDownloadFileDestination(): Promise<void> {
    if (dialog.kind !== "download" || dialog.keys.length !== 1 || dialog.prefixes.length > 0) {
      return;
    }
    const source = dialog.source;
    try {
      const destination = await api.chooseSavePath(
        suggestedDownloadFilePath(
          dialog.destinationKind === "file"
            ? dialog.destination
            : dialog.destination || snapshot?.config.defaultDownloadDirectory || "",
          dialog.keys[0] ?? "download",
          dialog.destinationKind,
        ),
      );
      if (closeStaleDownloadDialog(source)) {
        return;
      }
      if (destination) {
        setDialog((current) =>
          current.kind === "download" && isSameDialogSource(current.source, source)
            ? { ...current, destination, destinationKind: "file", rememberDefault: false }
            : current,
        );
      }
    } catch (error) {
      if (closeStaleDownloadDialog(source)) {
        return;
      }
      setPage((current) => ({
        ...current,
        status: `Download destination selection failed: ${userActionErrorMessage(error)}`,
      }));
    }
  }

  async function confirmDownload(): Promise<void> {
    if (dialog.kind !== "download") {
      return;
    }
    if (closeStaleDownloadDialog(dialog.source)) {
      return;
    }
    const downloadDialog = dialog;
    const source = dialog.source;
    let destination = dialog.destination.trim();
    if (!destination) {
      let selected: string | undefined;
      try {
        selected =
          dialog.destinationKind === "file"
            ? await api.chooseSavePath(
                suggestedDownloadFilePath(
                  snapshot?.config.defaultDownloadDirectory ?? "",
                  dialog.keys[0] ?? "download",
                  "directory",
                ),
              )
            : await api.chooseDirectory(snapshot?.config.defaultDownloadDirectory);
      } catch (error) {
        if (closeStaleDownloadDialog(source)) {
          return;
        }
        setPage((current) => ({
          ...current,
          status: `Download destination selection failed: ${userActionErrorMessage(error)}`,
        }));
        return;
      }
      if (closeStaleDownloadDialog(source)) {
        return;
      }
      if (!selected) {
        return;
      }
      destination = selected;
    }
    try {
      const shouldStoreDownloadPreferences = dialog.destinationKind === "directory";
      if (
        (shouldStoreDownloadPreferences && dialog.rememberDefault) ||
        dialog.alwaysAsk !== (snapshot?.config.alwaysAskDownloadDirectory ?? false)
      ) {
        const next = await api.setDownloadPreferences(
          shouldStoreDownloadPreferences && dialog.rememberDefault
            ? destination
            : snapshot?.config.defaultDownloadDirectory,
          dialog.alwaysAsk,
        );
        applyDownloadPreferencesSnapshot(next);
        if (
          !isActiveDialogSource(latestActiveTab(), source) ||
          !isActiveDialogSourceInState(next.state, source)
        ) {
          setDialog((current) =>
            isSameDownloadDialog(current, downloadDialog) ? { kind: "none" } : current,
          );
          setPage((current) => ({
            ...current,
            status: STALE_DOWNLOAD_SELECTION_STATUS,
          }));
          return;
        }
      }
      await api.startDownload({
        connectionId: source.connectionId,
        bucket: source.bucket,
        keys: dialog.keys,
        prefixes: dialog.prefixes,
        destination,
        destinationKind: dialog.destinationKind,
        conflictPolicy: dialog.conflictPolicy,
      });
      setDialog((current) =>
        isSameDownloadDialog(current, downloadDialog) ? { kind: "none" } : current,
      );
    } catch (error) {
      if (closeStaleDownloadDialogFor(downloadDialog)) {
        return;
      }
      setPage((current) => ({
        ...current,
        status: `Download start failed: ${userActionErrorMessage(error)}`,
      }));
    }
  }

  function closeStaleDownloadDialogFor(downloadDialog: DownloadDialogState): boolean {
    if (isActiveDialogSource(latestActiveTab(), downloadDialog.source)) {
      return false;
    }
    setDialog((current) =>
      isSameDownloadDialog(current, downloadDialog) ? { kind: "none" } : current,
    );
    setPage((current) => ({
      ...current,
      status: STALE_DOWNLOAD_SELECTION_STATUS,
    }));
    return true;
  }

  async function requestUpload(
    paths?: string[],
    source = dialogSourceFromTab(activeTabValue),
  ): Promise<void> {
    if (!source) {
      return;
    }
    let selectedPaths = paths;
    if (!selectedPaths) {
      try {
        selectedPaths = await api.chooseUploadPaths();
      } catch (error) {
        if (closeStaleUploadDialog(source)) {
          return;
        }
        setPage((current) => ({
          ...current,
          status: `Upload file selection failed: ${userActionErrorMessage(error)}`,
        }));
        return;
      }
    }
    if (closeStaleUploadDialog(source)) {
      return;
    }
    const usablePaths = selectedPaths.filter((path) => path.trim());
    if (usablePaths.length === 0) {
      return;
    }
    setDialog({
      kind: "upload",
      paths: usablePaths,
      source,
      prefix: source.prefix,
      conflictPolicy: "overwrite",
    });
  }

  async function confirmUpload(): Promise<void> {
    if (dialog.kind !== "upload") {
      return;
    }
    if (closeStaleUploadDialog(dialog.source)) {
      return;
    }
    const uploadDialog = dialog;
    try {
      await api.startUpload({
        connectionId: dialog.source.connectionId,
        bucket: dialog.source.bucket,
        prefix: dialog.prefix,
        paths: dialog.paths,
        conflictPolicy: dialog.conflictPolicy,
      });
      setDialog((current) =>
        isSameUploadDialog(current, uploadDialog) ? { kind: "none" } : current,
      );
      applyOptimisticUpload(uploadDialog);
    } catch (error) {
      if (closeStaleUploadDialogFor(uploadDialog)) {
        return;
      }
      setPage((current) => ({
        ...current,
        status: `Upload start failed: ${userActionErrorMessage(error)}`,
      }));
    }
  }

  function applyOptimisticUpload(uploadDialog: UploadDialogState): void {
    const tab = latestActiveTab();
    if (!tab || !isActiveDialogSource(tab, uploadDialog.source)) {
      setPage((current) => ({ ...current, status: "Upload queued." }));
      return;
    }
    const uploadedRows = optimisticUploadRows(uploadDialog.paths, uploadDialog.prefix);
    if (uploadedRows.length === 0) {
      setPage((current) => ({ ...current, status: "Upload queued." }));
      return;
    }
    setPage((current) => {
      const existingIds = new Set(current.rows.map((row) => row.id));
      const rows = mergeRows(current.rows, uploadedRows);
      const addedCount = uploadedRows.filter((row) => !existingIds.has(row.id)).length;
      return {
        ...current,
        rows,
        status:
          addedCount > 0
            ? `Upload queued; added ${addedCount.toLocaleString()} loaded ${
                addedCount === 1 ? "row" : "rows"
              }.`
            : "Upload queued.",
      };
    });
  }

  function closeStaleUploadDialog(source: DialogSource): boolean {
    if (isActiveDialogSource(latestActiveTab(), source)) {
      return false;
    }
    setDialog((current) =>
      current.kind === "upload" && isSameDialogSource(current.source, source)
        ? { kind: "none" }
        : current,
    );
    setPage((current) => ({
      ...current,
      status: STALE_UPLOAD_TARGET_STATUS,
    }));
    return true;
  }

  function closeStaleUploadDialogFor(uploadDialog: UploadDialogState): boolean {
    if (isActiveDialogSource(latestActiveTab(), uploadDialog.source)) {
      return false;
    }
    setDialog((current) =>
      isSameUploadDialog(current, uploadDialog) ? { kind: "none" } : current,
    );
    setPage((current) => ({
      ...current,
      status: STALE_UPLOAD_TARGET_STATUS,
    }));
    return true;
  }

  async function confirmRegionAdoption(): Promise<void> {
    if (dialog.kind !== "region-mismatch") {
      return;
    }
    const regionDialog = dialog;
    let next: RendererSnapshot;
    try {
      next = await api.rememberBucketRegion(
        regionDialog.connectionId,
        regionDialog.bucket,
        regionDialog.correctRegion,
      );
    } catch (error) {
      if (closeStaleRegionMismatchDialog(regionDialog)) {
        return;
      }
      setPage((current) => ({
        ...current,
        status: `Bucket region save failed: ${userActionErrorMessage(error)}`,
      }));
      return;
    }
    const retryTab = regionDialog.retryTab;
    const retryPath = regionDialog.retryPath;
    const retrySource = dialogSourceFromTab(retryTab);
    applyConfigSnapshot(next);
    if (closeStaleRegionMismatchDialog(regionDialog)) {
      return;
    }
    setDialog((current) =>
      isSameRegionMismatchDialog(current, regionDialog) ? { kind: "none" } : current,
    );
    if (
      !retryTab ||
      !retrySource ||
      !isActiveDialogSource(latestActiveTab(), retrySource) ||
      !isActiveDialogSourceInState(next.state, retrySource)
    ) {
      return;
    }
    const retryOptions = { regionAdoptionAttempted: true };
    if (retryPath !== undefined) {
      await jumpPathFromTab(retryTab, retryPath, retryOptions);
      return;
    }
    await refreshPrefix(retryTab, retryOptions);
  }

  function closeStaleRegionMismatchDialog(regionDialog: RegionMismatchDialogState): boolean {
    const retrySource = dialogSourceFromTab(regionDialog.retryTab);
    if (!retrySource || isActiveDialogSource(latestActiveTab(), retrySource)) {
      return false;
    }
    setDialog((current) =>
      isSameRegionMismatchDialog(current, regionDialog) ? { kind: "none" } : current,
    );
    setPage((current) => ({
      ...current,
      status: "Bucket region selection changed. Repeat the region adoption to continue.",
    }));
    return true;
  }

  async function requestDelete(
    rows = selectedRows,
    source = dialogSourceFromTab(activeTabValue),
  ): Promise<void> {
    if (!source) {
      return;
    }
    const keys = rows.filter((row) => row.type !== "prefix").map((row) => row.key);
    const prefixes = rows.filter((row) => row.type === "prefix").map((row) => row.key);
    if (keys.length === 0 && prefixes.length === 0) {
      return;
    }
    const versioned =
      Boolean(inspector?.versioningWarning) ||
      (await api
        .bucketVersioning(source.connectionId, source.bucket)
        .then(isBucketVersioningVisible)
        .catch(() => false));
    if (!isActiveDialogSource(latestActiveTab(), source)) {
      setPage((current) => ({
        ...current,
        status: "Delete selection changed. Select the items again to delete.",
      }));
      return;
    }
    setDialog({
      kind: "confirm-delete",
      keys,
      prefixes,
      source,
      plan: deleteConfirmationPlan({
        keys,
        prefixes,
        bucket: source.bucket,
        versioned,
      }),
      typed: "",
    });
  }

  async function confirmDelete(): Promise<void> {
    if (dialog.kind !== "confirm-delete") {
      return;
    }
    if (closeStaleDeleteDialog(dialog.source, dialog.keys, dialog.prefixes)) {
      return;
    }
    if (dialog.plan.level === "typed" && dialog.typed !== dialog.plan.typedValue) {
      return;
    }
    const source = dialog.source;
    const keys = dialog.keys;
    const prefixes = dialog.prefixes;
    try {
      await api.startDelete({
        connectionId: source.connectionId,
        bucket: source.bucket,
        keys,
        prefixes,
      });
      if (isActiveDialogSource(latestActiveTab(), source)) {
        await applyOptimisticDelete(source, keys, prefixes);
      }
      setDialog((current) =>
        isSameDeleteDialog(current, source, keys, prefixes) ? { kind: "none" } : current,
      );
    } catch (error) {
      if (closeStaleDeleteDialog(source, keys, prefixes)) {
        return;
      }
      setPage((current) => ({
        ...current,
        status: `Delete start failed: ${userActionErrorMessage(error)}`,
      }));
    }
  }

  async function applyOptimisticDelete(
    source: DialogSource,
    keys: string[],
    prefixes: string[],
  ): Promise<void> {
    const tab = latestActiveTab();
    if (!tab || !isActiveDialogSource(tab, source)) {
      return;
    }
    const deletedKeySet = new Set(keys);
    const removedRows = page.rows.filter((row) =>
      isRowDeletedByRequest(row, deletedKeySet, prefixes),
    );
    const removedRowIds = new Set(removedRows.map((row) => row.id));
    const selectedIds = new Set(selectedRowIdsForRows(tab, page.rows));
    const remainingSelectedRows = page.rows.filter(
      (row) => selectedIds.has(row.id) && !isRowDeletedByRequest(row, deletedKeySet, prefixes),
    );
    const selectionPatch: { selectedKeys: string[]; selectedRowIds: string[] } = {
      selectedKeys: uniqueStrings(remainingSelectedRows.map((row) => row.key)),
      selectedRowIds: remainingSelectedRows.map((row) => row.id),
    };
    const selectionChanged =
      !areStringArraysEqual(selectionPatch.selectedKeys, tab.selectedKeys) ||
      !areStringArraysEqual(selectionPatch.selectedRowIds, selectedRowIdsForRows(tab, page.rows));

    setPage((current) => {
      const rows = current.rows.filter(
        (row) => !isRowDeletedByRequest(row, deletedKeySet, prefixes),
      );
      const removedCount = current.rows.length - rows.length;
      if (removedCount === 0) {
        return current;
      }
      return {
        ...current,
        rows,
        status: `Delete queued; removed ${removedCount.toLocaleString()} loaded ${
          removedCount === 1 ? "row" : "rows"
        }.`,
      };
    });
    setFocusedRowId((current) => (current && removedRowIds.has(current) ? undefined : current));
    setSelectedIndexAnchor(undefined);
    setContextMenu(undefined);
    setBucketContextMenu(undefined);
    setInspector((current) =>
      current && isObjectKeyDeletedByRequest(current.key, deletedKeySet, prefixes)
        ? undefined
        : current,
    );
    setPreview((current) =>
      current && isObjectKeyDeletedByRequest(current.title, deletedKeySet, prefixes)
        ? undefined
        : current,
    );
    setPreviewRequest((current) =>
      current && isObjectKeyDeletedByRequest(current.key, deletedKeySet, prefixes)
        ? undefined
        : current,
    );
    if (
      previewCancelRef.current &&
      isObjectKeyDeletedByRequest(previewCancelRef.current.key, deletedKeySet, prefixes)
    ) {
      const cancelState = previewCancelRef.current;
      cancelState.canceled = true;
      previewCancelRef.current = undefined;
      void cancelPreviewRequest(cancelState.requestId);
    }
    if (!selectionChanged) {
      return;
    }
    applyTabSelectionPatch(tab.id, selectionPatch);
    try {
      const state = await api.updateTab({ ...tab, ...selectionPatch });
      if (
        isActiveDialogSource(latestActiveTab(), source) &&
        isActiveDialogSourceInState(state, source)
      ) {
        const currentSnapshot = snapshotRef.current ?? snapshot;
        if (currentSnapshot) {
          applySnapshot({ ...currentSnapshot, state });
        }
      }
    } catch (error) {
      if (isActiveDialogSource(latestActiveTab(), source)) {
        setPage((current) => ({
          ...current,
          status: `Delete queued, but selection cleanup failed: ${userActionErrorMessage(error)}`,
        }));
      }
    }
  }

  function selectedRowIdsForRows(tab: BrowseTabState, rows: ObjectRow[]): string[] {
    const selectedRowIds = tab.selectedRowIds ?? [];
    if (selectedRowIds.length > 0) {
      return selectedRowIds;
    }
    const selectedKeys = new Set(tab.selectedKeys);
    return rows.filter((row) => selectedKeys.has(row.key)).map((row) => row.id);
  }

  function applyTabSelectionPatch(
    tabIdToPatch: BrowseTabState["id"],
    patch: { selectedKeys: string[]; selectedRowIds: string[] },
  ): void {
    const currentSnapshot = snapshotRef.current ?? snapshot;
    if (!currentSnapshot) {
      return;
    }
    applySnapshot({
      ...currentSnapshot,
      state: {
        ...currentSnapshot.state,
        tabs: currentSnapshot.state.tabs.map((item) =>
          item.id === tabIdToPatch ? { ...item, ...patch } : item,
        ),
      },
    });
  }

  function closeStaleDeleteDialog(
    source: DialogSource,
    keys: string[],
    prefixes: string[],
  ): boolean {
    if (isActiveDialogSource(latestActiveTab(), source)) {
      return false;
    }
    setDialog((current) =>
      isSameDeleteDialog(current, source, keys, prefixes) ? { kind: "none" } : current,
    );
    setPage((current) => ({
      ...current,
      status: "Delete selection changed. Select the items again to delete.",
    }));
    return true;
  }

  function openRenameDialog(
    rows = selectedRows,
    source = dialogSourceFromTab(activeTabValue),
    operation: RemoteCopyMode = "move",
    mode: "move-dialog" | "single-object" = "move-dialog",
  ): void {
    if (!source || rows.length === 0) {
      return;
    }
    const prefixes = rows.filter((row) => row.type === "prefix").map((row) => row.key);
    const singleObject =
      mode === "single-object" && operation === "move" && rows.length === 1
        ? rows.find((row) => row.type === "object")
        : undefined;
    const typedTarget =
      prefixes.length === 0 ? undefined : prefixes.length === 1 ? "prefix" : "bucket";
    const typedValue =
      typedTarget === "prefix" ? prefixes[0] : typedTarget === "bucket" ? source.bucket : undefined;
    setDialog({
      kind: "rename",
      rows,
      source,
      operation,
      destinationBucket: source.bucket,
      destinationPrefix: source.prefix,
      remoteConflictPolicy: "cancel",
      singleObjectName: singleObject
        ? singleObjectRenameDefaultName(singleObject, source.prefix)
        : undefined,
      typed: "",
      typedTarget,
      typedValue,
    });
  }

  async function confirmRename(): Promise<void> {
    if (dialog.kind !== "rename") {
      return;
    }
    if (
      closeStaleRenameDialog(
        dialog.source,
        dialog.rows,
        dialog.destinationBucket,
        dialog.destinationPrefix,
        dialog.operation,
        dialog.remoteConflictPolicy,
        dialog.singleObjectName,
      )
    ) {
      return;
    }
    if (isRenameDisabled(dialog)) {
      return;
    }
    const source = dialog.source;
    const rows = dialog.rows;
    const destinationBucket = dialog.destinationBucket;
    const destinationPrefix = dialog.destinationPrefix;
    const remoteConflictPolicy = dialog.remoteConflictPolicy;
    const singleObject = singleObjectRenameRow(dialog);
    const plan =
      (singleObject ? singleObjectRenamePlan(dialog) : undefined) ??
      buildRenamePlan({
        sourceBucket: source.bucket,
        destinationBucket: destinationBucket || source.bucket,
        sourcePrefix: rows.some((row) => row.type === "prefix")
          ? rows.find((row) => row.type === "prefix")?.key
          : undefined,
        currentPrefix: source.prefix,
        destinationPrefix,
        operation: dialog.operation,
        remoteConflictPolicy,
        rows,
      });
    try {
      await api.startRename(source.connectionId, plan);
      if (singleObject) {
        await applyOptimisticSingleObjectRename(dialog, singleObject, plan);
      }
      setDialog((current) =>
        isSameRenameDialog(
          current,
          source,
          rows,
          destinationBucket,
          destinationPrefix,
          dialog.operation,
          remoteConflictPolicy,
          dialog.singleObjectName,
        )
          ? { kind: "none" }
          : current,
      );
    } catch (error) {
      if (
        closeStaleRenameDialog(
          source,
          rows,
          destinationBucket,
          destinationPrefix,
          dialog.operation,
          remoteConflictPolicy,
          dialog.singleObjectName,
        )
      ) {
        return;
      }
      setPage((current) => ({
        ...current,
        status: `${dialog.operation === "copy" ? "Copy" : "Rename"} start failed: ${userActionErrorMessage(error)}`,
      }));
    }
  }

  async function applyOptimisticSingleObjectRename(
    renameDialog: RenameDialogState,
    row: ObjectRow,
    plan: RenamePlan,
  ): Promise<void> {
    const tab = latestActiveTab();
    const item = plan.items[0];
    if (!tab || !isActiveDialogSource(tab, renameDialog.source) || !item) {
      return;
    }
    const destinationBucket = plan.destinationBucket || renameDialog.source.bucket;
    if (destinationBucket !== renameDialog.source.bucket) {
      setPage((current) => ({ ...current, status: "Rename queued." }));
      return;
    }
    const destinationKey = item.destinationKey;
    const renamedRow = renamedObjectRow(row, destinationKey, renameDialog.source.prefix);
    const sourceId = row.id;
    const destinationId = renamedRow.id;
    const hasLoadedSource = page.rows.some((currentRow) => currentRow.id === sourceId);
    const hasLoadedDestination = page.rows.some(
      (currentRow) => currentRow.id === destinationId && currentRow.id !== sourceId,
    );
    if (hasLoadedDestination && renameDialog.remoteConflictPolicy !== "overwrite") {
      setPage((current) => ({ ...current, status: "Rename queued; destination already loaded." }));
      return;
    }
    if (!hasLoadedSource) {
      setPage((current) => ({ ...current, status: "Rename queued." }));
      return;
    }
    setPage((current) => {
      const rows = current.rows.flatMap((currentRow) => {
        if (currentRow.id === sourceId) {
          return [renamedRow];
        }
        if (currentRow.id === destinationId) {
          return [];
        }
        return [currentRow];
      });
      return {
        ...current,
        rows,
        status: "Rename queued; updated loaded row.",
      };
    });
    setFocusedRowId((current) => (current === sourceId ? destinationId : current));
    setSelectedIndexAnchor(undefined);
    setContextMenu(undefined);
    const selectedRowIds = selectedRowIdsForRows(tab, page.rows);
    if (selectedRowIds.includes(sourceId)) {
      const selectedRowsBefore = page.rows.filter((currentRow) =>
        selectedRowIds.includes(currentRow.id),
      );
      const selectionPatch = {
        selectedKeys: uniqueStrings(
          selectedRowsBefore.map((currentRow) =>
            currentRow.id === sourceId ? destinationKey : currentRow.key,
          ),
        ),
        selectedRowIds: uniqueStrings(
          selectedRowIds.map((rowId) => (rowId === sourceId ? destinationId : rowId)),
        ),
      };
      applyTabSelectionPatch(tab.id, selectionPatch);
      try {
        const state = await api.updateTab({ ...tab, ...selectionPatch });
        if (
          isActiveDialogSource(latestActiveTab(), renameDialog.source) &&
          isActiveDialogSourceInState(state, renameDialog.source)
        ) {
          const currentSnapshot = snapshotRef.current ?? snapshot;
          if (currentSnapshot) {
            applySnapshot({ ...currentSnapshot, state });
          }
        }
      } catch (error) {
        if (isActiveDialogSource(latestActiveTab(), renameDialog.source)) {
          setPage((current) => ({
            ...current,
            status: `Rename queued, but selection cleanup failed: ${userActionErrorMessage(error)}`,
          }));
        }
      }
    }
    setInspector((current) =>
      current?.key === row.key
        ? {
            ...current,
            key: destinationKey,
            escapedKey: escapeKeyForDisplay(destinationKey),
            s3Uri: `s3://${renameDialog.source.bucket}/${destinationKey}`,
          }
        : current,
    );
    setPreview((current) =>
      current?.title === row.key ? { ...current, title: destinationKey } : current,
    );
    setPreviewRequest((current) =>
      current?.key === row.key ? { ...current, key: destinationKey } : current,
    );
    if (previewCancelRef.current?.key === row.key) {
      previewCancelRef.current = { ...previewCancelRef.current, key: destinationKey };
    }
  }

  function closeStaleRenameDialog(
    source: DialogSource,
    rows: ObjectRow[],
    destinationBucket: string,
    destinationPrefix: string,
    operation: RemoteCopyMode,
    remoteConflictPolicy: RemoteConflictPolicy,
    singleObjectName?: string,
  ): boolean {
    if (isActiveDialogSource(latestActiveTab(), source)) {
      return false;
    }
    setDialog((current) =>
      isSameRenameDialog(
        current,
        source,
        rows,
        destinationBucket,
        destinationPrefix,
        operation,
        remoteConflictPolicy,
        singleObjectName,
      )
        ? { kind: "none" }
        : current,
    );
    setPage((current) => ({
      ...current,
      status:
        operation === "copy"
          ? "Copy selection changed. Select the items again to copy."
          : "Rename selection changed. Select the items again to rename or move.",
    }));
    return true;
  }

  async function confirmTags(): Promise<void> {
    if (dialog.kind !== "tags") {
      return;
    }
    if (closeStaleTagsDialog(dialog.source, dialog.key, dialog.tags)) {
      return;
    }
    const tags = parseKeyValueLines(dialog.tags);
    if (tagDialogWarnings(dialog.tags).length > 0) {
      return;
    }
    const source = dialog.source;
    const key = dialog.key;
    const tagText = dialog.tags;
    try {
      await api.startTagEdit({
        connectionId: source.connectionId,
        bucket: source.bucket,
        key,
        tags,
      });
      setDialog((current) =>
        isSameTagsDialog(current, source, key, tagText) ? { kind: "none" } : current,
      );
    } catch (error) {
      if (closeStaleTagsDialog(source, key, tagText)) {
        return;
      }
      setPage((current) => ({
        ...current,
        status: `Tag edit start failed: ${userActionErrorMessage(error)}`,
      }));
    }
  }

  function closeStaleTagsDialog(source: DialogSource, key: string, tags: string): boolean {
    if (isActiveDialogSource(latestActiveTab(), source)) {
      return false;
    }
    setDialog((current) =>
      isSameTagsDialog(current, source, key, tags) ? { kind: "none" } : current,
    );
    setPage((current) => ({
      ...current,
      status: "Tag edit selection changed. Select the object again to edit tags.",
    }));
    return true;
  }

  async function confirmMetadata(): Promise<void> {
    if (dialog.kind !== "metadata") {
      return;
    }
    if (closeStaleMetadataDialog(dialog)) {
      return;
    }
    if (
      metadataRewriteRestoreWarning(dialog.storageClass) ||
      metadataDialogHasInvalidUserMetadata(dialog) ||
      metadataDialogHasDuplicateUserMetadata(dialog) ||
      !metadataDialogHasChanges(dialog)
    ) {
      return;
    }
    const metadataDialog = dialog;
    const metadata = metadataValuesFromDialog(dialog);
    try {
      await api.startMetadataRewrite({
        connectionId: metadataDialog.source.connectionId,
        bucket: metadataDialog.source.bucket,
        key: metadataDialog.key,
        ...(metadataDialog.storageClass ? { storageClass: metadataDialog.storageClass } : {}),
        contentType: metadata.contentType,
        contentDisposition: metadata.contentDisposition,
        contentEncoding: metadata.contentEncoding,
        cacheControl: metadata.cacheControl,
        userMetadata: metadata.userMetadata,
      });
      setDialog((current) =>
        isSameMetadataDialog(current, metadataDialog) ? { kind: "none" } : current,
      );
    } catch (error) {
      if (closeStaleMetadataDialog(metadataDialog)) {
        return;
      }
      setPage((current) => ({
        ...current,
        status: `Metadata rewrite start failed: ${userActionErrorMessage(error)}`,
      }));
    }
  }

  function closeStaleMetadataDialog(metadataDialog: MetadataDialogState): boolean {
    if (isActiveDialogSource(latestActiveTab(), metadataDialog.source)) {
      return false;
    }
    setDialog((current) =>
      isSameMetadataDialog(current, metadataDialog) ? { kind: "none" } : current,
    );
    setPage((current) => ({
      ...current,
      status: "Metadata rewrite selection changed. Select the object again to rewrite metadata.",
    }));
    return true;
  }

  async function confirmPresign(): Promise<void> {
    if (dialog.kind !== "presign") {
      return;
    }
    if (closeStalePresignDialog(dialog.source)) {
      return;
    }
    const source = dialog.source;
    const expires = boundedPresignExpiry(dialog.expires);
    try {
      const result = await api.presign({
        connectionId: source.connectionId,
        bucket: source.bucket,
        key: dialog.key,
        expiresInSeconds: expires,
        filename: dialog.filename || undefined,
      });
      if (closeStalePresignDialog(source)) {
        return;
      }
      setDialog((current) =>
        current.kind === "presign" &&
        isSameDialogSource(current.source, source) &&
        current.key === dialog.key
          ? { ...current, expires, result }
          : current,
      );
    } catch (error) {
      if (closeStalePresignDialog(source)) {
        return;
      }
      setDialog((current) =>
        current.kind === "presign" &&
        isSameDialogSource(current.source, source) &&
        current.key === dialog.key
          ? { ...current, expires }
          : current,
      );
      setPage((current) => ({
        ...current,
        status:
          normalizedProviderError(error)?.message ??
          (error instanceof Error ? error.message : "Presigned URL generation failed."),
      }));
    }
  }

  function closeStalePresignDialog(source: DialogSource): boolean {
    if (isActiveDialogSource(latestActiveTab(), source)) {
      return false;
    }
    setDialog((current) =>
      current.kind === "presign" && isSameDialogSource(current.source, source)
        ? { kind: "none" }
        : current,
    );
    setPage((current) => ({
      ...current,
      status: "Presign selection changed. Select the object again to create a presigned URL.",
    }));
    return true;
  }

  async function copySelection(
    kind: "key" | "uri",
    rows = selectedRows,
    source = dialogSourceFromTab(activeTabValue),
  ): Promise<void> {
    if (rows.length === 0) {
      return;
    }
    const text =
      kind === "uri" && source?.bucket
        ? rows.map((row) => `s3://${source.bucket}/${row.key}`).join("\n")
        : rows.map((row) => row.key).join("\n");
    await copyText(kind === "uri" ? "Copy selected S3 URIs" : "Copy selected keys", text, source);
  }

  async function copyBucketName(): Promise<void> {
    const source = dialogSourceFromTab(activeTabValue);
    const bucket = source?.bucket;
    if (bucket) {
      await copyText("Copy bucket name", bucket, source);
    }
  }

  async function copyInspectorRawKey(): Promise<void> {
    const source = dialogSourceFromTab(activeTabValue);
    if (inspector?.key) {
      await copyText("Copy raw key", inspector.key, source);
    }
  }

  async function copyInspectorS3Uri(): Promise<void> {
    const source = dialogSourceFromTab(activeTabValue);
    if (inspector?.s3Uri) {
      await copyText("Copy S3 URI", inspector.s3Uri, source);
    }
  }

  function runContextMenuAction(action: (menu: ContextMenuState) => void): void {
    const menu = contextMenu;
    if (!menu) {
      return;
    }
    setContextMenu(undefined);
    if (!isActiveDialogSource(latestActiveTab(), menu.source)) {
      setPage((current) => ({
        ...current,
        status: "Context menu selection changed. Open the menu again to act on items.",
      }));
      return;
    }
    action(menu);
  }

  function runBucketContextMenuAction(action: (menu: BucketContextMenuState) => void): void {
    const menu = bucketContextMenu;
    if (!menu) {
      return;
    }
    setBucketContextMenu(undefined);
    if (!isActiveConnectionDialogSource(latestActiveTab(), menu.source)) {
      setPage((current) => ({
        ...current,
        status: "Bucket context changed. Open the bucket menu again to continue.",
      }));
      return;
    }
    action(menu);
  }

  async function runLocalTransferAction(label: string, action: () => Promise<void>): Promise<void> {
    try {
      await action();
    } catch (error) {
      setPage((current) => ({
        ...current,
        status: `${label} failed: ${userActionErrorMessage(error)}`,
      }));
    }
  }

  async function cancelTransfer(id: TransferItem["id"]): Promise<void> {
    try {
      await api.cancelTransfer(id);
    } catch (error) {
      setPage((current) => ({
        ...current,
        status: `Cancel transfer failed: ${userActionErrorMessage(error)}`,
      }));
    }
  }

  async function cancelOperation(id: OperationReport["id"]): Promise<void> {
    try {
      await api.cancelOperation(id);
    } catch (error) {
      setPage((current) => ({
        ...current,
        status: `Cancel operation failed: ${userActionErrorMessage(error)}`,
      }));
    }
  }

  async function retryTransfer(id: TransferItem["id"]): Promise<void> {
    try {
      await api.retryTransfer(id);
    } catch (error) {
      setPage((current) => ({
        ...current,
        status: `Retry transfer failed: ${userActionErrorMessage(error)}`,
      }));
    }
  }

  async function retryOperation(id: OperationReport["id"]): Promise<void> {
    try {
      await api.retryOperation(id);
    } catch (error) {
      setPage((current) => ({
        ...current,
        status: `Retry operation failed: ${userActionErrorMessage(error)}`,
      }));
    }
  }

  async function copyText(label: string, text: string, source?: CopyContextSource): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
    } catch (error) {
      if (source && !isActiveCopyContextSource(latestActiveTab(), source)) {
        setPage((current) => ({
          ...current,
          status: STALE_COPY_STATUS,
        }));
        return;
      }
      setPage((current) => ({
        ...current,
        status: `${label} failed: ${userActionErrorMessage(error)}`,
      }));
    }
  }

  async function saveManualBucket(openAfterSave = false): Promise<void> {
    if (dialog.kind !== "manual-bucket") {
      return;
    }
    const source = dialog.source;
    const connection = (snapshotRef.current ?? snapshot)?.config.connections.find(
      (item) => item.id === source.connectionId,
    );
    if (!connection || !isActiveConnectionDialogSource(latestActiveTab(), source)) {
      closeStaleManualBucketDialog();
      return;
    }
    const bucket = normalizeManualBucketName(dialog.bucket);
    if (!bucket) {
      return;
    }
    const pinnedBuckets = uniqueStrings([...connection.pinnedBuckets, bucket]);
    const alreadyPinned = connection.pinnedBuckets.includes(bucket);
    try {
      if (!alreadyPinned) {
        const next = await api.updateConnection({
          id: connection.id,
          pinnedBuckets,
        });
        applyConfigSnapshot(next);
        if (!isActiveConnectionDialogSourceInState(next.state, source)) {
          closeStaleManualBucketDialog();
          return;
        }
      }
      await loadBucketsWithVisibleBucket(connection.id, bucket, "unverified", { source });
      if (!isActiveConnectionDialogSource(latestActiveTab(), source)) {
        closeStaleManualBucketDialog();
        return;
      }
      setDialog({ kind: "none" });
    } catch (error) {
      setPage((current) => ({
        ...current,
        status: `Manual bucket save failed: ${userActionErrorMessage(error)}`,
      }));
      return;
    }
    if (openAfterSave) {
      await chooseBucket(bucket);
    }
  }

  function openManualBucketDialog(): void {
    const source = connectionDialogSourceFromTab(activeTabValue);
    if (!source) {
      return;
    }
    setDialog({ kind: "manual-bucket", bucket: "", source });
  }

  function closeStaleManualBucketDialog(): void {
    setDialog({ kind: "none" });
    setBucketListNotice(undefined);
    setPage((current) => ({
      ...current,
      status: "Manual bucket context changed. Open the bucket dialog again to continue.",
    }));
  }

  async function importCandidate(
    candidate: ImportCandidate,
    acceptedHttpWarning = false,
  ): Promise<void> {
    const requiresHttpWarning =
      candidate.requiresHttpWarning ??
      Boolean(isHttpEndpoint(candidate.endpoint) && candidate.hasSecret);
    if (requiresHttpWarning && !acceptedHttpWarning) {
      setDialog((current) =>
        current.kind === "connection"
          ? { ...current, importError: undefined, importHttpWarningCandidate: candidate }
          : { kind: "connection", importHttpWarningCandidate: candidate },
      );
      return;
    }
    setDialog((current) =>
      current.kind === "connection"
        ? { ...current, importError: undefined, importingCandidateId: candidate.id }
        : current,
    );
    try {
      const next = acceptedHttpWarning
        ? await api.importConnection(candidate.id, true)
        : await api.importConnection(candidate.id);
      applyConfigSnapshot(next);
      setDialog({ kind: "none" });
    } catch (error) {
      const message = `Import failed: ${userActionErrorMessage(error)}`;
      setDialog((current) =>
        current.kind === "connection"
          ? {
              ...current,
              importError: message,
              importingCandidateId: undefined,
            }
          : current,
      );
      setPage((current) => ({
        ...current,
        status: message,
      }));
    }
  }

  async function loadImportCandidates(): Promise<void> {
    setDialog((current) =>
      current.kind === "connection"
        ? { ...current, importError: undefined, importLoading: true }
        : { kind: "connection", importLoading: true },
    );
    try {
      const candidates = await api.importCandidates();
      setDialog((current) =>
        current.kind === "connection"
          ? {
              ...current,
              importCandidates: candidates,
              importError: undefined,
              importHttpWarningCandidate: undefined,
              importLoading: false,
            }
          : current,
      );
    } catch (error) {
      const message = `Import discovery failed: ${userActionErrorMessage(error)}`;
      setDialog((current) =>
        current.kind === "connection"
          ? {
              ...current,
              importCandidates: [],
              importError: message,
              importLoading: false,
            }
          : current,
      );
      setPage((current) => ({
        ...current,
        status: message,
      }));
    }
  }

  function openConnectionEditor(connectionToEdit: ConnectionMetadata): void {
    setDialog({
      kind: "connection",
      connection: connectionToEdit,
      validation: connectionToEdit.lastValidation,
    });
  }

  async function testConnectionFromEditor(connectionToTest?: ConnectionMetadata): Promise<void> {
    const connection =
      connectionToTest ?? (dialog.kind === "connection" ? dialog.connection : undefined);
    if (!connection) {
      return;
    }
    const source = connectionDialogSourceFromTab(activeTabValue);
    setDialog({
      kind: "connection",
      connection,
      validation: dialog.kind === "connection" ? dialog.validation : connection.lastValidation,
      testing: true,
    });
    setTestingConnectionId(connection.id);
    try {
      const validation = await api.testConnection(connection.id);
      let next: RendererSnapshot;
      try {
        next = await api.snapshot();
      } catch (error) {
        setDialog({
          kind: "connection",
          connection,
          validation,
          testing: false,
        });
        setPage((current) => ({
          ...current,
          status: `Connection snapshot refresh failed: ${userActionErrorMessage(error)}`,
        }));
        return;
      }
      const refreshedConnection =
        next.config.connections.find((item) => item.id === connection.id) ?? connection;
      applyConfigSnapshot(next);
      setDialog({
        kind: "connection",
        connection: refreshedConnection,
        validation,
        testing: false,
      });
      const refreshedActiveTab = next.state.tabs.find((tab) => tab.id === next.state.activeTabId);
      if (
        refreshedActiveTab?.connectionId === connection.id &&
        (!source || isActiveConnectionDialogSource(latestActiveTab(), source))
      ) {
        void loadBuckets(connection.id, source ? { source } : {});
      }
    } catch (error) {
      const normalizedError = normalizedProviderError(error);
      const message = normalizedError?.message.trim() || userActionErrorMessage(error);
      setDialog({
        kind: "connection",
        connection,
        validation: {
          ok: false,
          checkedAt: new Date().toISOString(),
          message,
          ...(normalizedError ? { error: normalizedError } : {}),
        },
        testing: false,
      });
      setPage((current) => ({
        ...current,
        status: `Connection test failed: ${message}`,
      }));
    } finally {
      setTestingConnectionId(undefined);
    }
  }

  async function saveConnection(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const input = {
      displayName: String(form.get("displayName") ?? ""),
      provider: String(form.get("provider") ?? "custom") as CreateConnectionInput["provider"],
      endpoint: String(form.get("endpoint") ?? ""),
      region: String(form.get("region") ?? "us-east-1"),
      addressing: String(form.get("addressing") ?? "path") as CreateConnectionInput["addressing"],
      customCaBundlePath: stringOrUndefined(form.get("customCaBundlePath")),
      skipTlsVerify: form.get("skipTlsVerify") === "on",
      acceptedHttpWarning: form.get("acceptedHttpWarning") === "on",
      pinnedBuckets: String(form.get("pinnedBuckets") ?? "")
        .split(/[,\n]/u)
        .map((bucket) => bucket.trim())
        .filter(Boolean),
    } satisfies Omit<CreateConnectionInput, "secret">;
    const secret = {
      accessKeyId: String(form.get("accessKeyId") ?? ""),
      secretAccessKey: String(form.get("secretAccessKey") ?? ""),
      sessionToken: stringOrUndefined(form.get("sessionToken")),
      sessionExpiresAt: stringOrUndefined(form.get("sessionExpiresAt")),
    };
    const editingConnection =
      dialog.kind === "connection" && dialog.connection ? dialog.connection : undefined;
    try {
      const next = editingConnection
        ? await api.updateConnection({
            ...input,
            id: editingConnection.id,
            ...(secret.accessKeyId && secret.secretAccessKey ? { secret } : {}),
          } satisfies UpdateConnectionInput)
        : await api.createConnection({ ...input, secret });
      applyConfigSnapshot(next);
      setDialog({ kind: "none" });
    } catch (error) {
      setPage((current) => ({
        ...current,
        status: `Connection save failed: ${userActionErrorMessage(error)}`,
      }));
    }
  }

  async function confirmRemoveConnection(): Promise<void> {
    if (dialog.kind !== "confirm-remove-connection") {
      return;
    }
    const connection = dialog.connection;
    try {
      const next = await api.removeConnection(connection.id);
      const shouldReplaceActiveConnection = dialog.source
        ? dialog.source.connectionId === connection.id &&
          isActiveConnectionSelectionSource(latestActiveTab(), dialog.source)
        : latestActiveTab()?.connectionId === connection.id;
      applyConfigSnapshot(next);
      setDialog({ kind: "none" });
      if (!shouldReplaceActiveConnection) {
        return;
      }
      const fallbackConnection = next.config.connections[0];
      if (fallbackConnection) {
        await selectConnection(fallbackConnection.id);
        return;
      }
      await clearActiveConnectionSelection();
    } catch (error) {
      setPage((current) => ({
        ...current,
        status: `Connection removal failed: ${userActionErrorMessage(error)}`,
      }));
    }
  }

  function requestDeleteBucket(bucket: BucketSummary, source: ConnectionDialogSource): void {
    if (!isActiveConnectionDialogSource(latestActiveTab(), source)) {
      setPage((current) => ({
        ...current,
        status: "Bucket context changed. Open the bucket menu again to continue.",
      }));
      return;
    }
    setDialog({ kind: "confirm-delete-bucket", bucket, source, typed: "" });
  }

  async function confirmDeleteBucket(): Promise<void> {
    if (dialog.kind !== "confirm-delete-bucket") {
      return;
    }
    const { bucket, source, typed } = dialog;
    if (typed !== bucket.name) {
      return;
    }
    if (!isActiveConnectionDialogSource(latestActiveTab(), source)) {
      closeStaleDeleteBucketDialog(bucket, source);
      return;
    }
    const removePinnedBucket = isLocalPinnedBucketRemoval(bucket);
    try {
      if (removePinnedBucket) {
        const connection = (snapshotRef.current ?? snapshot)?.config.connections.find(
          (item) => item.id === source.connectionId,
        );
        if (!connection) {
          closeDeleteBucketDialogAsStale(bucket, source);
          return;
        }
        const next = await api.updateConnection({
          id: connection.id,
          pinnedBuckets: connection.pinnedBuckets.filter((item) => item !== bucket.name),
        });
        applyConfigSnapshot(next);
      } else {
        await api.deleteBucket(source.connectionId, bucket.name);
      }
    } catch (error) {
      if (closeStaleDeleteBucketDialog(bucket, source)) {
        return;
      }
      setPage((current) => ({
        ...current,
        status: `${removePinnedBucket ? "Remove pinned bucket" : "Delete bucket"} failed: ${userActionErrorMessage(error)}`,
      }));
      return;
    }
    if (!isActiveConnectionDialogSource(latestActiveTab(), source)) {
      closeStaleDeleteBucketDialog(bucket, source);
      return;
    }
    setDialog((current) =>
      isSameDeleteBucketDialog(current, bucket, source) ? { kind: "none" } : current,
    );
    setBuckets((current) => current.filter((item) => item.name !== bucket.name));
    setBucketListNotice(undefined);

    const active = latestActiveTab();
    if (
      active?.id === source.tabId &&
      active.connectionId === source.connectionId &&
      active.bucket === bucket.name
    ) {
      const nextTab: BrowseTabState = {
        ...active,
        bucket: undefined,
        prefix: "",
        filterText: "",
        sort: undefined,
        selectedKeys: [],
        selectedRowIds: [],
        loaded: false,
        historyBack: [],
        historyForward: [],
      };
      try {
        const state = await api.updateTab(nextTab);
        if (isActiveConnectionDialogSource(latestActiveTab(), source)) {
          const currentSnapshot = snapshotRef.current ?? snapshot;
          if (currentSnapshot) {
            applySnapshot({ ...currentSnapshot, state });
          }
        }
      } catch (error) {
        setPage((current) => ({
          ...current,
          status: `Bucket deleted, but clearing the active tab failed: ${userActionErrorMessage(error)}`,
        }));
        return;
      }
      clearInspectorDetails();
      setPreview(undefined);
      setSelectedIndexAnchor(undefined);
      setFocusedRowId(undefined);
      setContextMenu(undefined);
      setBucketContextMenu(undefined);
      setPage({
        rows: [],
        isTruncated: false,
        loading: false,
        status: `${removePinnedBucket ? "Removed pinned bucket" : "Deleted bucket"} ${bucket.name}. Choose a bucket.`,
        fullyLoaded: false,
      });
      return;
    }

    setPage((current) => ({
      ...current,
      status: `${removePinnedBucket ? "Removed pinned bucket" : "Deleted bucket"} ${bucket.name}.`,
    }));
  }

  function closeStaleDeleteBucketDialog(
    bucket: BucketSummary,
    source: ConnectionDialogSource,
  ): boolean {
    if (isActiveConnectionDialogSource(latestActiveTab(), source)) {
      return false;
    }
    closeDeleteBucketDialogAsStale(bucket, source);
    return true;
  }

  function closeDeleteBucketDialogAsStale(
    bucket: BucketSummary,
    source: ConnectionDialogSource,
  ): void {
    setDialog((current) =>
      isSameDeleteBucketDialog(current, bucket, source) ? { kind: "none" } : current,
    );
    setPage((current) => ({
      ...current,
      status: "Bucket context changed. Open the bucket menu again to continue.",
    }));
  }

  async function clearActiveConnectionSelection(): Promise<void> {
    const reset: Partial<BrowseTabState> = {
      connectionId: undefined,
      bucket: undefined,
      prefix: "",
      filterText: "",
      sort: undefined,
      selectedKeys: [],
      selectedRowIds: [],
      loaded: false,
      historyBack: [],
      historyForward: [],
    };
    let status = "Choose a connection.";
    const source = connectionSelectionSourceFromTab(activeTabValue);
    try {
      const updated = await updateActiveTab(reset, source ? { source } : {});
      if (!updated) {
        return;
      }
    } catch (error) {
      if (source && !isActiveConnectionSelectionSource(latestActiveTab(), source)) {
        setPage((current) => ({
          ...current,
          loading: false,
          status: STALE_TAB_LIFECYCLE_STATUS,
        }));
        return;
      }
      status = `Connection removal cleanup failed: ${userActionErrorMessage(error)}`;
      const currentSnapshot = snapshotRef.current ?? snapshot;
      if (currentSnapshot) {
        applySnapshot({
          ...currentSnapshot,
          state: {
            ...currentSnapshot.state,
            tabs: currentSnapshot.state.tabs.map((item) =>
              item.id === currentSnapshot.state.activeTabId ? { ...item, ...reset } : item,
            ),
          },
        });
      }
    }
    invalidateBucketListRequest();
    clearBrowserSelection();
    setBuckets([]);
    setPage({
      rows: [],
      isTruncated: false,
      loading: false,
      status,
      fullyLoaded: false,
    });
  }

  async function runPaletteAction(value: string): Promise<void> {
    const tab = activeTabValue;
    setPaletteOpen(false);
    setPaletteQuery("");
    setPaletteQuerySeeded(false);
    if (value === "refresh" && tab) {
      await refreshPrefix(tab);
    } else if (value === "new-tab") {
      await openNewTab();
    } else if (value === "close-tab") {
      await closeActiveTab();
    } else if (value === "focus-path") {
      focusPathInput();
    } else if (value === "new-connection") {
      setDialog({ kind: "connection" });
    } else if (value === "add-manual-bucket") {
      openManualBucketDialog();
    } else if (value === "edit-active-connection" && activeConnectionValue) {
      openConnectionEditor(activeConnectionValue);
    } else if (value === "test-active-connection" && activeConnectionValue) {
      openConnectionEditor(activeConnectionValue);
      await testConnectionFromEditor(activeConnectionValue);
    } else if (value === "import-connections" && importAvailable) {
      await loadImportCandidates();
    } else if (value === "toggle-inspector") {
      await toggleInspector();
    } else if (value === "toggle-transfers") {
      await toggleTransferDrawer();
    } else if (value === "cycle-theme") {
      setThemeMode(nextThemeMode(themeMode));
    } else if (value === "refresh-buckets" && activeConnectionValue) {
      await loadBuckets(activeConnectionValue.id, {
        preserveOnError: true,
        source: connectionDialogSourceFromTab(activeTabValue),
      });
    } else if (value === "open-diagnostics") {
      await setDiagnosticsOpen(true);
    } else if (value === "close-diagnostics") {
      await setDiagnosticsOpen(false);
    } else if (value === "download") {
      await requestDownload();
    } else if (value === "download-options") {
      await requestDownload(true);
    } else if (value === "upload") {
      await requestUpload();
    } else if (value === "delete-selection") {
      await requestDelete();
    } else if (value === "rename-selection") {
      openRenameDialog();
    } else if (value === "copy-selection") {
      openRenameDialog(selectedRows, dialogSourceFromTab(activeTabValue), "copy");
    } else if (value === "preview-object" && selectedRows[0]) {
      await previewObject(selectedRows[0].key);
    } else if (value === "edit-tags" && selectedRows[0]) {
      await openTagsDialog(selectedRows[0].key);
    } else if (value === "edit-metadata" && selectedRows[0]) {
      await openMetadataDialog(selectedRows[0].key);
    } else if (value === "presign-object" && selectedRows[0]) {
      await openPresignDialog(selectedRows[0].key);
    } else if (value === "select-all") {
      await selectAllLoaded();
    } else if (value === "copy-key" && selectedRows[0]) {
      await copySelection("key");
    } else if (value === "copy-uri" && tab?.bucket) {
      await copySelection("uri");
    } else if (value.startsWith("connection:")) {
      await selectConnection(value.slice("connection:".length) as ConnectionId);
    } else if (value.startsWith("bucket:")) {
      await chooseBucket(value.slice("bucket:".length));
    } else if (value.startsWith("jump:")) {
      await jumpPath(value.slice("jump:".length));
    }
  }

  function onTableScroll(): void {
    const element = tableRef.current;
    if (!element || !page.isTruncated || page.loading) {
      return;
    }
    if (element.scrollTop + element.clientHeight > element.scrollHeight - 320) {
      void prefetchNextPage();
    }
  }

  function handleUploadDragOver(event: DragEvent<HTMLElement>): void {
    if (!hasUploadDragPayload(event) || !dialogSourceFromTab(activeTabValue)) {
      return;
    }
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
    setDraggingUpload(true);
  }

  function handleUploadDragLeave(event: DragEvent<HTMLElement>): void {
    if (
      event.currentTarget instanceof Node &&
      event.relatedTarget instanceof Node &&
      event.currentTarget.contains(event.relatedTarget)
    ) {
      return;
    }
    setDraggingUpload(false);
  }

  function handleUploadDrop(event: DragEvent<HTMLElement>): void {
    const source = dialogSourceFromTab(activeTabValue);
    if (!source || !hasUploadDragPayload(event)) {
      return;
    }
    event.preventDefault();
    setDraggingUpload(false);
    const files = Array.from(event.dataTransfer.files);
    const items = event.dataTransfer.items ? Array.from(event.dataTransfer.items) : [];
    void (async () => {
      let paths: string[];
      try {
        paths = await api.droppedFilePaths(files, items);
      } catch (error) {
        setPage((current) => ({
          ...current,
          status: `Dropped upload inspection failed: ${userActionErrorMessage(error)}`,
        }));
        return;
      }
      if (paths.length === 0) {
        setPage((current) => ({
          ...current,
          status: "Dropped items did not expose local paths for upload.",
        }));
        return;
      }
      await requestUpload(paths, source);
    })();
  }

  function hasUploadDragPayload(event: DragEvent<HTMLElement>): boolean {
    return event.dataTransfer.types.includes("Files");
  }

  if (!snapshot) {
    return (
      <main className="boot">
        {startupError ? (
          <div className="boot-panel" role="alert">
            <AlertTriangle />
            <strong>Startup failed.</strong>
            <p>{startupError}</p>
            <AppButton onClick={() => void loadInitialSnapshot()}>Retry</AppButton>
          </div>
        ) : (
          <Loader2 className="spin" aria-label="Loading Bucky" />
        )}
      </main>
    );
  }

  const tab = activeTabValue;
  const connection = activeConnectionValue;
  const activeRowElementId =
    focusedRowId && visibleRows.some((row) => row.id === focusedRowId)
      ? objectRowElementId(focusedRowId)
      : undefined;
  const canRefreshEmptyState =
    Boolean(tab?.connectionId && tab.bucket) &&
    !page.loading &&
    page.rows.length === 0 &&
    page.status !== "End of prefix.";
  const emptyRefreshLabel =
    page.status === "Refresh to load." ? "Refresh to load" : "Retry refresh";
  const importAvailable =
    snapshot.capabilities.importAwsReadable || snapshot.capabilities.importRcloneReadable;
  const paletteActions = buildPaletteActions({
    buckets,
    includeJumpAction: !paletteQuerySeeded,
    importAvailable,
    query: paletteQuery,
    selectedRows,
    snapshot,
    tab,
  });
  const statusWarnings: StatusWarning[] = [
    ...snapshot.capabilities.warnings
      .filter((message) => !isSetupOnlyCapabilityWarning(message))
      .map((message) => ({
        key: `capability:${message}`,
        message,
      })),
    ...(connection?.skipTlsVerify
      ? [
          {
            key: `connection:${connection.id}:tls`,
            message: "TLS verification is disabled for this connection.",
          },
        ]
      : []),
    ...(connection &&
    isHttpEndpoint(connection.endpoint) &&
    connectionHasStoredSecret(connection) &&
    !connection.acceptedHttpWarning
      ? [
          {
            key: `connection:${connection.id}:http`,
            message: "This endpoint sends credentials over unencrypted HTTP.",
          },
        ]
      : []),
  ].filter((warning) => !dismissedWarningKeys.has(warning.key));
  const importUnavailableMessage =
    "AWS CLI and rclone import files are unreadable or absent in this runtime.";

  return (
    <main
      className={draggingUpload ? "app-shell upload-dragging" : "app-shell"}
      onDragLeave={handleUploadDragLeave}
      onDragOver={handleUploadDragOver}
      onDrop={handleUploadDrop}
    >
      {draggingUpload && (
        <output className="upload-drop-hint">
          <Upload aria-hidden="true" />
          <span>Drop files or folders to upload</span>
        </output>
      )}
      <aside className="sidebar">
        <div className="section-title">
          <span className="section-heading">
            <span>Connections</span>
            <span className="section-count">
              {formatConnectionCount(snapshot.config.connections.length)}
            </span>
          </span>
          <div className="section-actions">
            {connection && (
              <AppButton
                aria-label="Edit active connection"
                className="icon-button"
                onClick={() => openConnectionEditor(connection)}
                title="Edit active connection"
              >
                <Edit3 />
              </AppButton>
            )}
            <AppButton
              aria-label="New connection"
              className="icon-button"
              onClick={() => setDialog({ kind: "connection" })}
              title="New connection"
            >
              <Plus />
            </AppButton>
          </div>
        </div>
        <div className="connection-list">
          {snapshot.config.connections.map((item) => {
            const status = item.id === testingConnectionId ? "loading" : item.status;
            const errorDetail = connectionErrorDetail(item, status);
            return (
              <AppButton
                aria-label={`Select connection ${item.displayName}`}
                className={item.id === connection?.id ? "connection active" : "connection"}
                key={item.id}
                onClick={() => void selectConnection(item.id)}
              >
                <span className="provider-icon">
                  <HardDriveDownload />
                </span>
                <span>
                  <strong>{item.displayName}</strong>
                  <small>{connectionProviderSummary(item)}</small>
                  <small className="connection-status-line">
                    <span className={`status-dot ${status}`} />
                    {connectionStatusSummary(item, status)}
                  </small>
                  {errorDetail && <small className="status-detail">{errorDetail}</small>}
                </span>
              </AppButton>
            );
          })}
        </div>
        <div className="section-title">
          <span className="section-heading">
            <span>Buckets</span>
            <span className="section-count">{formatBucketCount(buckets.length)}</span>
          </span>
          {connection && (
            <div className="section-actions">
              <AppButton
                aria-label="Add manual bucket"
                className="icon-button"
                onClick={openManualBucketDialog}
                title="Add manual bucket"
              >
                <Plus />
              </AppButton>
              <AppButton
                aria-label="Refresh buckets"
                className="icon-button"
                onClick={() =>
                  void loadBuckets(connection.id, {
                    preserveOnError: true,
                    source: connectionDialogSourceFromTab(activeTabValue),
                  })
                }
                title="Refresh buckets"
              >
                <RefreshCw />
              </AppButton>
            </div>
          )}
        </div>
        {bucketListNotice && (
          <div
            aria-live={bucketListNotice.kind === "error" ? "assertive" : "polite"}
            className={`bucket-status ${bucketListNotice.kind}`}
            role={bucketListNotice.kind === "error" ? "alert" : "status"}
          >
            {bucketListNotice.kind === "loading" ? <Loader2 className="spin" /> : <AlertTriangle />}
            <span className="bucket-status-copy">
              {bucketListNotice.title && <strong>{bucketListNotice.title}</strong>}
              <span>{bucketListNotice.message}</span>
            </span>
            {bucketListNotice.kind === "error" && connection && (
              <AppButton
                aria-label="Retry bucket refresh"
                className="secondary-button bucket-status-action"
                onClick={() =>
                  void loadBuckets(connection.id, {
                    preserveOnError: true,
                    source: connectionDialogSourceFromTab(activeTabValue),
                  })
                }
              >
                <RefreshCw />
                Retry
              </AppButton>
            )}
          </div>
        )}
        <div className="bucket-list">
          {buckets.map((bucket) => {
            const errorDetail = bucketErrorDetail(bucket);
            return (
              <AppButton
                aria-current={bucket.name === tab?.bucket ? "page" : undefined}
                aria-label={`Open bucket ${bucket.name}`}
                className={bucket.name === tab?.bucket ? "bucket active" : "bucket"}
                key={bucket.name}
                onAuxClick={(event) => openBucketFromAuxClick(bucket.name, event)}
                onClick={() => void chooseBucket(bucket.name)}
                onContextMenu={(event) => openBucketContextMenu(bucket, event)}
              >
                <Folder />
                <span>
                  <span>{bucket.name}</span>
                  <small>{bucketStatusSummary(bucket)}</small>
                  {errorDetail && <small className="status-detail">{errorDetail}</small>}
                </span>
              </AppButton>
            );
          })}
        </div>
        <div className="capabilities" aria-label="Runtime capabilities">
          <span title={`Desktop integration: ${snapshot.capabilities.desktopIntegration}`}>
            {snapshot.capabilities.desktopIntegration}
          </span>
          <span
            title={`Secret storage: ${
              snapshot.capabilities.keyringAvailable ? "system keyring" : "plaintext fallback"
            }`}
          >
            {snapshot.capabilities.keyringAvailable ? "keyring" : "plaintext fallback"}
          </span>
        </div>
      </aside>

      <section className="workspace">
        <header className="topbar">
          <div className="tabs">
            {snapshot.state.tabs.map((item) => (
              <div
                className={item.id === tab?.id ? "tab active" : "tab"}
                key={item.id}
                onAuxClick={(event) => closeTabFromAuxClick(item, event)}
              >
                <AppButton
                  aria-current={item.id === tab?.id ? "page" : undefined}
                  aria-label={`Activate tab ${item.bucket ?? "New tab"}`}
                  className="tab-activate"
                  onClick={() => void activateTab(item)}
                  title={
                    item.prefix
                      ? `${item.bucket ?? "New tab"} · ${item.prefix}`
                      : (item.bucket ?? "New tab")
                  }
                >
                  <span className="tab-title">{item.bucket ?? "New tab"}</span>
                </AppButton>
                <AppButton
                  aria-label={`Close tab ${item.bucket ?? "New tab"}`}
                  className="tab-close icon-button subtle"
                  onClick={() => void closeTab(item)}
                  title="Close tab"
                  type="button"
                >
                  <X />
                </AppButton>
              </div>
            ))}
            <AppButton
              aria-label="New tab"
              className="icon-button"
              onClick={() => void openNewTab()}
              title="New tab"
            >
              <Plus />
            </AppButton>
          </div>
          <div className="toolbar">
            <AppButton
              aria-label="Back"
              className="icon-button subtle"
              disabled={!tab?.historyBack?.length}
              onClick={() => void navigateHistory("back")}
              title="Back"
            >
              <ChevronLeft />
            </AppButton>
            <AppButton
              aria-label="Forward"
              className="icon-button subtle"
              disabled={!tab?.historyForward?.length}
              onClick={() => void navigateHistory("forward")}
              title="Forward"
            >
              <ChevronRight />
            </AppButton>
            <AppButton
              aria-label="Up"
              className="icon-button subtle"
              disabled={!tab?.prefix}
              onClick={() => void navigateUp()}
              title="Up"
            >
              <ArrowUp />
            </AppButton>
            <AppButton
              aria-label="Refresh"
              className="icon-button"
              onClick={() => tab && void refreshPrefix(tab)}
              title="Refresh"
            >
              <RefreshCw />
            </AppButton>
            <AppButton
              aria-label="Upload files or folders"
              className="icon-button"
              disabled={!tab?.connectionId || !tab.bucket}
              onClick={() => void requestUpload()}
              title="Upload files or folders"
            >
              <Upload />
            </AppButton>
            <PathBar inputRef={pathInputRef} value={tab?.prefix ?? ""} onSubmit={jumpPath} />
            <label className="bucket-filter">
              <ListFilter />
              <input
                aria-label="Toolbar filter loaded rows"
                ref={filterInputRef}
                value={tab?.filterText ?? ""}
                onChange={(event) => void updateFilterText(event.currentTarget.value)}
                placeholder="Filter loaded rows"
              />
            </label>
            <div className="toolbar-filter-status">
              {page.isTruncated && !page.fullyLoaded && (
                <>
                  <span className="filter-scope">
                    {tab?.filterText ? "Filtering" : "Showing"} {page.rows.length.toLocaleString()}{" "}
                    loaded rows; more may exist.
                  </span>
                  <AppButton
                    aria-label={tab?.filterText ? "Load all and filter" : "Load all rows"}
                    title={estimateLoadAll(page.rows.length, page.isTruncated).message}
                    onClick={() => requestLoadAll(tab?.filterText ? "filter" : "manual")}
                  >
                    {tab?.filterText ? "Load all and filter" : "Load all"}
                  </AppButton>
                </>
              )}
              {page.fullyLoaded && tab?.filterText && (
                <span className="filter-scope">
                  Filtering all {page.rows.length.toLocaleString()} rows
                </span>
              )}
              <span className="loaded-count">
                {page.loading && <Loader2 className="spin" />}
                {visibleRows.length.toLocaleString()} / {page.rows.length.toLocaleString()}
              </span>
            </div>
            <AppButton
              aria-label="Toggle inspector"
              aria-pressed={snapshot.state.layout.inspectorOpen}
              className={
                snapshot.state.layout.inspectorOpen
                  ? "icon-button active-tool"
                  : "icon-button subtle"
              }
              onClick={() => void toggleInspector()}
              title="Toggle inspector"
            >
              <PanelRight />
            </AppButton>
            <AppButton
              aria-label="Toggle transfers"
              aria-pressed={snapshot.state.layout.transferDrawerOpen}
              className={
                snapshot.state.layout.transferDrawerOpen
                  ? "icon-button active-tool"
                  : "icon-button subtle"
              }
              onClick={() => void toggleTransferDrawer()}
              title="Toggle transfers"
            >
              <Download />
            </AppButton>
            <AppButton
              aria-label={`Theme: ${themeModeLabel(themeMode)}`}
              className="icon-button subtle"
              onClick={() => setThemeMode(nextThemeMode(themeMode))}
              title={`Theme: ${themeModeLabel(themeMode)}`}
            >
              <ThemeIcon mode={themeMode} />
            </AppButton>
          </div>
        </header>

        {statusWarnings.length > 0 && (
          <div className="warning-stack">
            {statusWarnings.map((warning) => (
              <div className="warning-strip" key={warning.key}>
                <ShieldAlert />
                <span>{warning.message}</span>
                <AppButton
                  aria-label={`Dismiss warning: ${warning.message}`}
                  className="icon-button subtle warning-dismiss"
                  onClick={() =>
                    setDismissedWarningKeys((current) => new Set(current).add(warning.key))
                  }
                  title="Dismiss warning"
                >
                  <X />
                </AppButton>
              </div>
            ))}
          </div>
        )}

        <div
          className={
            snapshot.state.layout.inspectorOpen ? "content-grid" : "content-grid inspector-closed"
          }
        >
          <section className={draggingUpload ? "browser-panel upload-dragging" : "browser-panel"}>
            <div
              aria-activedescendant={activeRowElementId}
              aria-colcount={4}
              aria-label="Object list"
              aria-rowcount={visibleRows.length + 1}
              className="object-table"
              ref={tableRef}
              onKeyDown={(event) => void handleTableKeyDown(event)}
              onScroll={onTableScroll}
              role="grid"
              tabIndex={0}
            >
              <table>
                <colgroup>
                  <col className="object-table-name-column" />
                  <col className="object-table-type-column" />
                  <col className="object-table-size-column" />
                  <col className="object-table-modified-column" />
                </colgroup>
                <thead>
                  <tr aria-rowindex={1}>
                    <SortHeader column="name" columnIndex={1} tab={tab} onSort={requestSort} />
                    <SortHeader column="type" columnIndex={2} tab={tab} onSort={requestSort} />
                    <SortHeader column="size" columnIndex={3} tab={tab} onSort={requestSort} />
                    <SortHeader
                      column="lastModified"
                      columnIndex={4}
                      tab={tab}
                      onSort={requestSort}
                    />
                  </tr>
                </thead>
                <tbody>
                  {visibleRows.map((row, index) => {
                    const selected = tab ? selectedRowIdsForTab(tab).includes(row.id) : false;
                    return (
                      <tr
                        aria-rowindex={index + 2}
                        aria-selected={selected}
                        className={selected ? "selected" : ""}
                        id={objectRowElementId(row.id)}
                        key={row.id}
                        onClick={(event) => void selectRow(row, index, event)}
                        onContextMenu={(event) => void openRowContextMenu(row, index, event)}
                        onDoubleClick={() => void openRow(row)}
                      >
                        <th aria-colindex={1} scope="row">
                          {row.type === "prefix" ? (
                            <FolderOpen />
                          ) : row.type === "folder-marker" ? (
                            <Folder />
                          ) : (
                            <File />
                          )}
                          <span className="row-name">{row.displayName}</span>
                          {row.status && row.status !== "normal" && (
                            <span className={`row-status ${row.status}`}>
                              {formatRowStatus(row)}
                            </span>
                          )}
                        </th>
                        <td aria-colindex={2}>{formatRowTypeForDisplay(row)}</td>
                        <td aria-colindex={3}>{formatBytes(row.size)}</td>
                        <td aria-colindex={4}>{formatTimestamp(row.lastModified)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {visibleRows.length === 0 && (
                <div className="empty-state">
                  <span>{page.status}</span>
                  {canRefreshEmptyState && (
                    <AppButton
                      aria-label={emptyRefreshLabel}
                      className="empty-state-action"
                      onClick={() => tab && void refreshPrefix(tab)}
                      type="button"
                    >
                      <RefreshCw />
                      {emptyRefreshLabel}
                    </AppButton>
                  )}
                </div>
              )}
            </div>
            <footer aria-label="Browser status" className="statusbar">
              <span className="statusbar-group">
                <span>{formatItemCount(page.rows.length)}</span>
                <span>{formatSelectionCount(selectedRows.length)}</span>
                <span>{page.status}</span>
              </span>
              {pageListRequest && (
                <AppButton
                  aria-label={
                    pageListRequest.kind === "prefetch"
                      ? "Cancel next page load"
                      : "Cancel prefix load"
                  }
                  disabled={pageListRequest.canceling}
                  onClick={cancelPageListRequest}
                  type="button"
                >
                  {pageListRequest.canceling ? "Canceling" : "Cancel load"}
                </AppButton>
              )}
              {loadAllRequest && (
                <AppButton
                  aria-label="Cancel load all rows"
                  disabled={loadAllRequest.canceling}
                  onClick={cancelLoadAllRows}
                  type="button"
                >
                  {loadAllRequest.canceling ? "Canceling" : "Cancel load all"}
                </AppButton>
              )}
              <span className="statusbar-group statusbar-context">
                <span>{page.isTruncated ? "More available" : "Complete"}</span>
                {browserStatusLocation && <span>{browserStatusLocation}</span>}
              </span>
            </footer>
          </section>

          <aside
            aria-hidden={snapshot.state.layout.inspectorOpen ? undefined : "true"}
            className={snapshot.state.layout.inspectorOpen ? "inspector" : "inspector collapsed"}
          >
            <Inspector
              bucket={tab?.bucket}
              details={inspector}
              previewRequest={previewRequest}
              selectedRows={selectedRows}
              onPreview={async () => {
                if (inspector) {
                  await previewObject(inspector.key);
                }
              }}
              onDownload={() => void requestDownload()}
              onDelete={() => void requestDelete()}
              onRename={() => openRenameDialog()}
              onTags={async () => {
                if (inspector) {
                  await openTagsDialog(inspector.key);
                }
              }}
              onMetadata={() => inspector && void openMetadataDialog(inspector.key)}
              onPresign={() => inspector && void openPresignDialog(inspector.key)}
              onCopyBucket={() => void copyBucketName()}
              onCopyRawKey={() => void copyInspectorRawKey()}
              onCopyS3Uri={() => void copyInspectorS3Uri()}
              onCopyKeys={() => void copySelection("key")}
              onCopyUris={() => void copySelection("uri")}
            />
          </aside>
        </div>

        <TransferDrawer
          open={snapshot.state.layout.transferDrawerOpen}
          transfers={transfers}
          reports={reports}
          onToggle={() => void toggleTransferDrawer()}
          onCancel={(id) => void cancelTransfer(id)}
          onCancelOperation={(id) => void cancelOperation(id)}
          onCopyPath={(path) =>
            void runLocalTransferAction("Copy local path", () =>
              navigator.clipboard.writeText(path),
            )
          }
          onOpen={(path) =>
            void runLocalTransferAction("Open local path", () => api.openPath(path))
          }
          onReveal={(path) =>
            void runLocalTransferAction("Reveal local path", () => api.revealPath(path))
          }
          onRetry={(id) => void retryTransfer(id)}
          onRetryOperation={(id) => void retryOperation(id)}
        />
      </section>

      <DiagnosticsPanel
        onSetOpen={setDiagnosticsOpen}
        state={snapshot.state}
        snapshot={snapshot}
        applyVerboseLoggingSnapshot={applyVerboseLoggingSnapshot}
        onStatus={(status) => setPage((current) => ({ ...current, status }))}
      />
      {paletteOpen && (
        <CommandPalette
          actions={paletteActions}
          query={paletteQuery}
          setQuery={updatePaletteQuery}
          onClose={() => {
            setPaletteOpen(false);
            setPaletteQuerySeeded(false);
          }}
          onAction={runPaletteAction}
        />
      )}
      {contextMenu && (
        <SelectionContextMenu
          position={contextMenu}
          selectedRows={contextMenu.rows}
          onClose={() => setContextMenu(undefined)}
          onDownload={() =>
            runContextMenuAction((menu) => void requestDownload(false, menu.rows, menu.source))
          }
          onDownloadOptions={() =>
            runContextMenuAction((menu) => void requestDownload(true, menu.rows, menu.source))
          }
          onRename={() => runContextMenuAction((menu) => openRenameDialog(menu.rows, menu.source))}
          onCopyRemote={() =>
            runContextMenuAction((menu) => openRenameDialog(menu.rows, menu.source, "copy"))
          }
          onDelete={() =>
            runContextMenuAction((menu) => void requestDelete(menu.rows, menu.source))
          }
          onCopyKeys={() =>
            runContextMenuAction((menu) => void copySelection("key", menu.rows, menu.source))
          }
          onCopyUris={() =>
            runContextMenuAction((menu) => void copySelection("uri", menu.rows, menu.source))
          }
          onPreview={(key) => runContextMenuAction(() => void previewObject(key))}
          onTags={(key) => runContextMenuAction(() => void openTagsDialog(key))}
          onMetadata={(key) => runContextMenuAction(() => void openMetadataDialog(key))}
          onPresign={(key) => runContextMenuAction(() => void openPresignDialog(key))}
        />
      )}
      {bucketContextMenu && (
        <BucketContextMenu
          position={bucketContextMenu}
          onClose={() => setBucketContextMenu(undefined)}
          onOpen={() =>
            runBucketContextMenuAction((menu) => {
              void chooseBucket(menu.bucket.name);
            })
          }
          onOpenNewTab={() =>
            runBucketContextMenuAction((menu) => {
              void openBucketInNewTab(menu.bucket.name);
            })
          }
          onCopyName={() =>
            runBucketContextMenuAction((menu) => {
              void copyText("Copy bucket name", menu.bucket.name, menu.source);
            })
          }
          onDelete={() =>
            runBucketContextMenuAction((menu) => requestDeleteBucket(menu.bucket, menu.source))
          }
        />
      )}
      {(preview || previewRequest) && (
        <PreviewOverlay
          preview={preview}
          previewRequest={previewRequest}
          onCancel={cancelPreview}
          onClose={closePreviewOverlay}
          onDownload={() => void requestDownload()}
        />
      )}
      <DialogRenderer
        dialog={dialog}
        importAvailable={importAvailable}
        importUnavailableMessage={importUnavailableMessage}
        setDialog={setDialog}
        selectedRows={selectedRows}
        currentPrefix={tab?.prefix ?? ""}
        connection={connection}
        connectionRemovalSource={connectionSelectionSourceFromTab(activeTabValue)}
        saveConnection={saveConnection}
        confirmDelete={confirmDelete}
        confirmRename={confirmRename}
        confirmTags={confirmTags}
        confirmMetadata={confirmMetadata}
        confirmPresign={confirmPresign}
        copyPresignedUrl={(url) => void copyText("Copy presigned URL", url)}
        chooseDownloadFileDestination={chooseDownloadFileDestination}
        chooseDownloadDestination={chooseDownloadDestination}
        confirmDownload={confirmDownload}
        confirmUpload={confirmUpload}
        confirmLoadAll={confirmLoadAll}
        confirmRowSoftCeiling={confirmRowSoftCeiling}
        confirmRegionAdoption={confirmRegionAdoption}
        confirmRemoveConnection={confirmRemoveConnection}
        confirmDeleteBucket={confirmDeleteBucket}
        importCandidate={importCandidate}
        loadImportCandidates={loadImportCandidates}
        saveManualBucket={saveManualBucket}
        testConnection={testConnectionFromEditor}
      />
    </main>
  );
}

function loadThemeMode(): ThemeMode {
  try {
    const value = window.localStorage.getItem(THEME_MODE_STORAGE_KEY);
    return isThemeMode(value) ? value : "system";
  } catch {
    return "system";
  }
}

function applyThemeMode(mode: ThemeMode): void {
  document.documentElement.dataset.theme = mode;
  document.documentElement.style.colorScheme = mode === "system" ? "light dark" : mode;
  try {
    window.localStorage.setItem(THEME_MODE_STORAGE_KEY, mode);
  } catch {
    // Local storage can be unavailable in restricted renderers; the in-memory mode still applies.
  }
}

function isThemeMode(value: string | null): value is ThemeMode {
  return value === "system" || value === "light" || value === "dark";
}

function nextThemeMode(mode: ThemeMode): ThemeMode {
  if (mode === "system") {
    return "light";
  }
  if (mode === "light") {
    return "dark";
  }
  return "system";
}

function themeModeLabel(mode: ThemeMode): string {
  if (mode === "system") {
    return "System";
  }
  if (mode === "light") {
    return "Light";
  }
  return "Dark";
}

function ThemeIcon({ mode }: { mode: ThemeMode }): ReactElement {
  if (mode === "system") {
    return <Monitor />;
  }
  if (mode === "light") {
    return <Sun />;
  }
  return <Moon />;
}

type AppButtonVariant = "default" | "secondary" | "primary" | "danger";

interface AppButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon?: ReactNode;
  variant?: AppButtonVariant;
}

function AppButton({
  children,
  className,
  icon,
  type = "button",
  variant = "default",
  ...props
}: AppButtonProps): ReactElement {
  return (
    <button className={appButtonClassName(variant, className)} type={type} {...props}>
      {icon}
      {children}
    </button>
  );
}

function appButtonClassName(
  variant: AppButtonVariant,
  className: string | undefined,
): string | undefined {
  const classes = [
    "app-button",
    variant === "primary" ? "primary-button" : undefined,
    variant === "secondary" ? "secondary-button" : undefined,
    variant === "danger" ? "danger-button" : undefined,
    className,
  ].filter(Boolean);
  return classes.length > 0 ? classes.join(" ") : undefined;
}

function PathBar({
  inputRef,
  value,
  onSubmit,
}: {
  inputRef?: RefObject<HTMLInputElement | null>;
  value: string;
  onSubmit(value: string): Promise<void>;
}): ReactElement {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  return (
    <form
      className="pathbar"
      onSubmit={(event) => {
        event.preventDefault();
        void onSubmit(draft);
      }}
    >
      <span>/</span>
      <input
        aria-label="Path or S3 URI"
        ref={inputRef}
        value={draft}
        onChange={(event) => setDraft(event.currentTarget.value)}
      />
    </form>
  );
}

function SortHeader({
  column,
  columnIndex,
  tab,
  onSort,
}: {
  column: ObjectTableSortColumn;
  columnIndex: number;
  tab?: BrowseTabState;
  onSort(column: ObjectTableSortColumn): Promise<void>;
}): ReactElement {
  const active = tab?.sort?.column === column;
  const label = SORT_COLUMN_LABELS[column];
  const ariaSort = active ? (tab?.sort?.direction === "desc" ? "descending" : "ascending") : "none";
  return (
    <th aria-colindex={columnIndex} aria-sort={ariaSort} scope="col">
      <AppButton
        aria-label={`Sort by ${label.toLowerCase()}`}
        className={active ? "sort active" : "sort"}
        onClick={() => void onSort(column)}
      >
        <span>{label}</span>
        <ChevronDown
          aria-hidden="true"
          className={active && tab?.sort?.direction === "desc" ? "flip" : ""}
        />
      </AppButton>
    </th>
  );
}

function objectRowElementId(rowId: string): string {
  const encoded = Array.from(rowId, (character) =>
    character.codePointAt(0)?.toString(16).padStart(2, "0"),
  ).join("-");
  return `object-row-${encoded}`;
}

function Inspector(props: {
  bucket?: string;
  details?: HeadObjectDetails;
  previewRequest?: PreviewRequestState;
  selectedRows: ObjectRow[];
  onPreview(): void;
  onDownload(): void;
  onDelete(): void;
  onRename(): void;
  onTags(): void;
  onMetadata(): void;
  onPresign(): void;
  onCopyBucket(): void;
  onCopyRawKey(): void;
  onCopyS3Uri(): void;
  onCopyKeys(): void;
  onCopyUris(): void;
}): ReactElement {
  if (!props.details && props.selectedRows.length === 0) {
    return (
      <div className="empty-inspector">
        <Info />
      </div>
    );
  }
  const details = props.selectedRows.length <= 1 ? props.details : undefined;
  return (
    <div className="inspector-body">
      {details ? (
        <>
          <div className="inspector-hero">
            <span className="inspector-hero-icon" aria-hidden="true">
              <File />
            </span>
            <h2>{details.key}</h2>
            <p>{formatObjectKindLabel(details.key, details.contentType)}</p>
          </div>
          <div className="inspector-actions inspector-primary-actions">
            <AppButton aria-label="Download" onClick={props.onDownload} title="Download">
              <Download />
              Download
            </AppButton>
            <AppButton aria-label="Copy S3 URI" onClick={props.onCopyS3Uri} title="Copy S3 URI">
              <Link />
              S3 URI
            </AppButton>
          </div>
          <div className="inspector-actions inspector-secondary-actions">
            <AppButton
              aria-label="Preview object"
              disabled={Boolean(props.previewRequest)}
              onClick={props.onPreview}
            >
              {props.previewRequest ? <Loader2 className="spin" /> : <File />}
              {props.previewRequest ? "Previewing" : "Preview"}
            </AppButton>
            <AppButton aria-label="Edit tags" onClick={props.onTags}>
              <Tags />
              Tags
            </AppButton>
            <AppButton aria-label="Rewrite metadata" onClick={props.onMetadata}>
              <Braces />
              Metadata
            </AppButton>
            <AppButton aria-label="Create presigned URL" onClick={props.onPresign}>
              <Link />
              Presign
            </AppButton>
            <AppButton aria-label="Rename or move" onClick={props.onRename} title="Rename or move">
              <Edit3 />
              Rename
            </AppButton>
            <AppButton aria-label="Delete" onClick={props.onDelete} title="Delete">
              <Trash2 />
              Delete
            </AppButton>
          </div>
          <dl>
            <dt>Bucket</dt>
            <dd>{details.bucket}</dd>
            <dt>Raw key</dt>
            <dd>{details.key}</dd>
            <dt>S3 URI</dt>
            <dd>{formatS3UriForDisplay(details.bucket, details.key)}</dd>
            <dt>Escaped key</dt>
            <dd>{details.escapedKey}</dd>
            <dt>Size</dt>
            <dd>{formatBytes(details.size)}</dd>
            <dt>Last modified</dt>
            <dd>{formatTimestamp(details.lastModified)}</dd>
            <dt>Storage class</dt>
            <dd>{details.storageClass ?? ""}</dd>
            <dt>Content type</dt>
            <dd>{details.contentType ?? ""}</dd>
            {details.contentDisposition && (
              <>
                <dt>Content disposition</dt>
                <dd>{details.contentDisposition}</dd>
              </>
            )}
            {details.contentEncoding && (
              <>
                <dt>Content encoding</dt>
                <dd>{details.contentEncoding}</dd>
              </>
            )}
            {details.cacheControl && (
              <>
                <dt>Cache control</dt>
                <dd>{details.cacheControl}</dd>
              </>
            )}
            <dt>ETag</dt>
            <dd>{details.etag ?? ""}</dd>
            {isMultipartEtag(details.etag) && (
              <>
                <dt>ETag note</dt>
                <dd>Multipart ETag; not a whole-file MD5 checksum.</dd>
              </>
            )}
            <dt>Checksums</dt>
            <dd>{formatChecksums(details.checksum)}</dd>
            <dt>Bucket region</dt>
            <dd>{details.detectedRegion ?? ""}</dd>
            <dt>User metadata</dt>
            <dd>{formatMetadata(details.metadata)}</dd>
            {details.tags !== undefined && (
              <>
                <dt>Tags</dt>
                <dd>{formatMetadata(details.tags) || "None"}</dd>
              </>
            )}
          </dl>
          {details.versioningWarning && (
            <div className="inline-warning">
              <AlertTriangle />
              {details.versioningWarning}
            </div>
          )}
          <div className="inspector-actions selection-copy-actions">
            <AppButton aria-label="Copy bucket name" onClick={props.onCopyBucket}>
              <Folder />
              Bucket
            </AppButton>
            <AppButton aria-label="Copy raw key" onClick={props.onCopyRawKey}>
              <KeyRound />
              Raw key
            </AppButton>
          </div>
        </>
      ) : (
        <>
          <div className="inspector-actions">
            <AppButton aria-label="Download" onClick={props.onDownload} title="Download">
              <Download />
            </AppButton>
            <AppButton aria-label="Rename or move" onClick={props.onRename} title="Rename or move">
              <Edit3 />
            </AppButton>
            <AppButton aria-label="Delete" onClick={props.onDelete} title="Delete">
              <Trash2 />
            </AppButton>
          </div>
          <SelectionInspector
            bucket={props.bucket}
            rows={props.selectedRows}
            onCopyBucket={props.onCopyBucket}
            onCopyKeys={props.onCopyKeys}
            onCopyUris={props.onCopyUris}
          />
        </>
      )}
    </div>
  );
}

function SelectionInspector({
  bucket,
  rows,
  onCopyBucket,
  onCopyKeys,
  onCopyUris,
}: {
  bucket?: string;
  rows: ObjectRow[];
  onCopyBucket(): void;
  onCopyKeys(): void;
  onCopyUris(): void;
}): ReactElement {
  const singleRow = rows.length === 1 ? rows[0] : undefined;
  const prefixCount = rows.filter((row) => row.type === "prefix").length;
  const folderMarkerCount = rows.filter((row) => row.type === "folder-marker").length;
  const objectCount = rows.filter((row) => row.type === "object").length;
  const loadedBytes = rows.reduce((total, row) => total + (row.size ?? 0), 0);
  const title = singleRow ? singleRow.key : `${rows.length.toLocaleString()} selected`;
  return (
    <>
      <h2>{title}</h2>
      <dl>
        <dt>Bucket</dt>
        <dd>{bucket ?? ""}</dd>
        <dt>Selected</dt>
        <dd>{pluralize(rows.length, "item")}</dd>
        <dt>Objects</dt>
        <dd>{pluralize(objectCount, "object")}</dd>
        <dt>Prefixes</dt>
        <dd>{pluralize(prefixCount, "prefix", "prefixes")}</dd>
        {folderMarkerCount > 0 && (
          <>
            <dt>Folder markers</dt>
            <dd>{pluralize(folderMarkerCount, "marker")}</dd>
          </>
        )}
        {objectCount > 0 && (
          <>
            <dt>Loaded size</dt>
            <dd>{formatBytes(loadedBytes)}</dd>
          </>
        )}
        {singleRow && (
          <>
            <dt>Type</dt>
            <dd>{formatRowTypeForDisplay(singleRow)}</dd>
            <dt>Key</dt>
            <dd>{singleRow.key}</dd>
            <dt>S3 URI</dt>
            <dd>{formatS3UriForDisplay(bucket, singleRow.key)}</dd>
            <dt>Storage class</dt>
            <dd>{singleRow.storageClass ?? ""}</dd>
            <dt>Last modified</dt>
            <dd>{formatTimestamp(singleRow.lastModified)}</dd>
          </>
        )}
      </dl>
      <div className="inspector-actions selection-copy-actions">
        <AppButton aria-label="Copy bucket name" disabled={!bucket} onClick={onCopyBucket}>
          <Folder />
          Bucket
        </AppButton>
        <AppButton aria-label="Copy selected keys" onClick={onCopyKeys}>
          <KeyRound />
          Keys
        </AppButton>
        <AppButton aria-label="Copy selected S3 URIs" disabled={!bucket} onClick={onCopyUris}>
          <Link />
          S3 URIs
        </AppButton>
      </div>
      {rows.length > 1 && (
        <div className="selection-list" aria-label="Selected rows">
          {rows.slice(0, 8).map((row) => (
            <div key={row.id}>
              {row.type === "prefix" ? <FolderOpen /> : <File />}
              <code>{row.key}</code>
              <span>{formatRowTypeForDisplay(row)}</span>
            </div>
          ))}
          {rows.length > 8 && <small>{rows.length - 8} more selected</small>}
        </div>
      )}
    </>
  );
}

function formatRowType(type: ObjectRow["type"]): string {
  if (type === "folder-marker") {
    return "Folder marker";
  }
  return type === "prefix" ? "Prefix" : "Object";
}

function formatRowTypeForDisplay(row: ObjectRow): string {
  if (row.type !== "object") {
    return formatRowType(row.type);
  }
  return formatObjectKindLabel(row.key, row.contentType);
}

function formatObjectKindLabel(key: string, contentType?: string): string {
  const normalizedType = contentType?.split(";", 1)[0]?.trim().toLowerCase();
  const normalizedKey = key.toLowerCase();
  if (
    normalizedType === "application/json" ||
    normalizedType?.endsWith("+json") ||
    normalizedKey.endsWith(".json")
  ) {
    return "JSON file";
  }
  if (
    normalizedKey.endsWith(".mdx") ||
    normalizedType === "text/mdx" ||
    normalizedType === "application/mdx"
  ) {
    return "MDX";
  }
  if (normalizedType === "text/markdown" || normalizedKey.endsWith(".md")) {
    return "Markdown";
  }
  if (normalizedType?.startsWith("image/")) {
    return `${normalizedType.slice("image/".length).toUpperCase()} image`;
  }
  if (normalizedType?.startsWith("text/")) {
    return `${titleCaseMimeSubtype(normalizedType.slice("text/".length))} text`;
  }
  return "Object";
}

function titleCaseMimeSubtype(value: string): string {
  return value
    .split(/[.+-]/u)
    .filter(Boolean)
    .map((part) => part.slice(0, 1).toUpperCase() + part.slice(1))
    .join(" ");
}

function formatRowStatus(row: ObjectRow): string {
  const label = row.status === "error" ? "Error" : "Warning";
  return row.error?.message ? `${label}: ${row.error.message}` : label;
}

function formatS3UriForDisplay(bucket: string | undefined, key: string): string {
  return bucket ? `s3://${bucket}/${escapeKeyForDisplay(key)}` : "";
}

function formatTimestamp(value: string | undefined): string {
  if (!value) {
    return "";
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return [
    [
      padDatePart(date.getUTCFullYear(), 4),
      padDatePart(date.getUTCMonth() + 1),
      padDatePart(date.getUTCDate()),
    ].join("-"),
    [
      padDatePart(date.getUTCHours()),
      padDatePart(date.getUTCMinutes()),
      padDatePart(date.getUTCSeconds()),
    ].join(":"),
  ].join(" ");
}

function padDatePart(value: number, length = 2): string {
  return value.toString().padStart(length, "0");
}

function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return `${count.toLocaleString()} ${count === 1 ? singular : plural}`;
}

function formatItemCount(count: number): string {
  return pluralize(count, "item");
}

function formatSelectionCount(count: number): string {
  return count === 0 ? "No selection" : `${count.toLocaleString()} selected`;
}

function formatOperationKind(kind: OperationReport["kind"]): string {
  return kind
    .split("-")
    .map((part) => part.slice(0, 1).toUpperCase() + part.slice(1))
    .join(" ");
}

function formatStatusLabel(status: TransferItem["status"]): string {
  return status.slice(0, 1).toUpperCase() + status.slice(1);
}

function countPreviewTextMatches(text: string | undefined, query: string): number {
  const matcher = previewFindMatcher(query);
  if (!text || !matcher) {
    return 0;
  }
  let count = 0;
  for (const _match of text.matchAll(matcher)) {
    count += 1;
  }
  return count;
}

function highlightPreviewText(text: string, query: string): ReactNode {
  const matcher = previewFindMatcher(query);
  if (!matcher) {
    return text;
  }
  const parts: ReactNode[] = [];
  let lastIndex = 0;
  let matchIndex = 0;
  for (const match of text.matchAll(matcher)) {
    const value = match[0];
    const index = match.index ?? lastIndex;
    if (index > lastIndex) {
      parts.push(text.slice(lastIndex, index));
    }
    parts.push(
      <mark className="preview-find-match" key={`preview-find-${matchIndex}`}>
        {value}
      </mark>,
    );
    lastIndex = index + value.length;
    matchIndex += 1;
  }
  if (matchIndex === 0) {
    return text;
  }
  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
  return parts;
}

function previewFindMatcher(query: string): RegExp | undefined {
  return query ? new RegExp(escapeRegExp(query), "giu") : undefined;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
}

function PreviewPane({
  findQuery,
  preview,
  onDownload,
}: {
  findQuery: string;
  preview: PreviewResult;
  onDownload(): void;
}): ReactElement {
  if (preview.kind === "image" && isSafeImagePreviewDataUrl(preview.dataUrl)) {
    return <img className="preview-image" src={preview.dataUrl} alt={preview.title} />;
  }
  if (preview.text !== undefined) {
    return <pre className="preview-text">{highlightPreviewText(preview.text, findQuery)}</pre>;
  }
  return (
    <div className="preview-message">
      <span>{preview.message ?? "Preview unavailable."}</span>
      <AppButton aria-label="Download object" onClick={onDownload} type="button">
        <Download />
        Download
      </AppButton>
    </div>
  );
}

function PreviewOverlay({
  preview,
  previewRequest,
  onCancel,
  onClose,
  onDownload,
}: {
  preview?: PreviewResult;
  previewRequest?: PreviewRequestState;
  onCancel(): void;
  onClose(): void;
  onDownload(): void;
}): ReactElement {
  const [findQuery, setFindQuery] = useState("");
  const bodyRef = useRef<HTMLDivElement>(null);
  const findInputRef = useRef<HTMLInputElement>(null);
  const title = preview?.title ?? previewRequest?.key ?? "Preview";
  const subtitle = preview
    ? `${formatPreviewKind(preview)} · ${formatBytes(preview.bytesFetched)} read`
    : "Loading preview";
  const matchCount = countPreviewTextMatches(preview?.text, findQuery);
  useEffect(() => {
    const focusFind = (event: globalThis.KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "f") {
        event.preventDefault();
        event.stopPropagation();
        findInputRef.current?.focus();
        findInputRef.current?.select();
      }
    };
    window.addEventListener("keydown", focusFind, { capture: true });
    return () => window.removeEventListener("keydown", focusFind, { capture: true });
  }, []);
  useEffect(() => {
    if (!findQuery) {
      return;
    }
    const firstMatch = bodyRef.current?.querySelector(".preview-find-match");
    if (firstMatch instanceof HTMLElement && typeof firstMatch.scrollIntoView === "function") {
      firstMatch.scrollIntoView({ block: "center" });
    }
  }, [findQuery, preview?.text]);
  return (
    <div
      className="modal-backdrop preview-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
      role="presentation"
    >
      <dialog aria-label="Object preview" aria-modal="true" className="preview-popover" open>
        <header className="preview-popover-header">
          <span aria-hidden="true" className="preview-popover-icon">
            <File />
          </span>
          <div className="preview-popover-title">
            <h2>{title}</h2>
            <p>{subtitle}</p>
          </div>
          <label className="preview-find">
            <ListFilter />
            <input
              aria-label="Find in preview"
              ref={findInputRef}
              value={findQuery}
              onChange={(event) => setFindQuery(event.currentTarget.value)}
              placeholder="Find in preview"
            />
            <span aria-live="polite" className="preview-find-count">
              {findQuery ? pluralize(matchCount, "match", "matches") : ""}
            </span>
          </label>
          <AppButton aria-label="Dismiss preview" className="modal-close" onClick={onClose}>
            <X />
          </AppButton>
        </header>
        <div className="preview-popover-body" ref={bodyRef}>
          {preview ? (
            <PreviewPane findQuery={findQuery} preview={preview} onDownload={onDownload} />
          ) : (
            <div className="preview-loading">
              <Loader2 className="spin" />
              <span>Loading preview</span>
            </div>
          )}
        </div>
        <footer className="preview-popover-actions">
          {previewRequest && (
            <AppButton
              aria-label="Cancel preview"
              disabled={previewRequest.canceling}
              onClick={onCancel}
              variant="secondary"
            >
              <X />
              {previewRequest.canceling ? "Canceling" : "Cancel"}
            </AppButton>
          )}
          <AppButton aria-label="Close preview" onClick={onClose} variant="primary">
            <Check />
            Close
          </AppButton>
        </footer>
      </dialog>
    </div>
  );
}

function formatPreviewKind(preview: PreviewResult): string {
  if (preview.kind === "image" && isSafeImagePreviewDataUrl(preview.dataUrl)) {
    return "Image preview";
  }
  if (preview.text !== undefined) {
    return "Text preview";
  }
  if (preview.kind === "error") {
    return "Preview error";
  }
  return "Preview";
}

function isSafeImagePreviewDataUrl(value: string | undefined): value is string {
  return (
    typeof value === "string" &&
    /^data:image\/(?:gif|jpeg|png|webp);base64,[a-z0-9+/]+=*$/iu.test(value)
  );
}

function TransferDrawer({
  open,
  transfers,
  reports,
  onToggle,
  onCancel,
  onCancelOperation,
  onCopyPath,
  onOpen,
  onReveal,
  onRetry,
  onRetryOperation,
}: {
  open: boolean;
  transfers: TransferItem[];
  reports: OperationReport[];
  onToggle(): void;
  onCancel(id: TransferItem["id"]): void;
  onCancelOperation(id: OperationReport["id"]): void;
  onCopyPath(path: string): void;
  onOpen(path: string): void;
  onReveal(path: string): void;
  onRetry(id: TransferItem["id"]): void;
  onRetryOperation(id: OperationReport["id"]): void;
}): ReactElement | null {
  if (!open) {
    return null;
  }
  return (
    <section aria-label="Transfers" className="transfer-drawer">
      <div className="drawer-header">
        <span>Transfers</span>
        <small>{reports[0]?.summary ?? ""}</small>
        <AppButton
          aria-expanded="true"
          aria-label="Hide transfers"
          className="icon-button subtle"
          onClick={onToggle}
          title="Hide transfers"
          type="button"
        >
          <ChevronDown className="flip" />
        </AppButton>
      </div>
      {open && (
        <>
          <div className="transfer-list">
            {transfers.slice(0, 8).map((transfer) => (
              <div className="transfer-item" key={transfer.id}>
                <span className={`status-dot ${transfer.status}`} />
                <span className="transfer-summary">
                  <strong>{transfer.key}</strong>
                  <small>
                    {formatStatusLabel(transfer.status)} · {formatTransferByteProgress(transfer)}
                    {transfer.message ? ` · ${transfer.message}` : ""}
                  </small>
                </span>
                {isCancelableTransfer(transfer) && (
                  <AppButton
                    aria-label={`Cancel transfer ${transfer.key}`}
                    onClick={() => onCancel(transfer.id)}
                  >
                    <X />
                  </AppButton>
                )}
                {transfer.destination && transfer.status === "succeeded" && (
                  <>
                    <AppButton
                      aria-label={`Reveal ${transfer.key}`}
                      onClick={() => onReveal(transfer.destination!)}
                    >
                      Reveal
                    </AppButton>
                    <AppButton
                      aria-label={`Open ${transfer.key}`}
                      onClick={() => onOpen(transfer.destination!)}
                    >
                      Open
                    </AppButton>
                    <AppButton
                      aria-label={`Copy local path for ${transfer.key}`}
                      onClick={() => onCopyPath(transfer.destination!)}
                    >
                      Copy
                    </AppButton>
                  </>
                )}
                {transfer.status === "failed" && (
                  <AppButton
                    aria-label={`Retry ${transfer.key}`}
                    onClick={() => onRetry(transfer.id)}
                  >
                    Retry
                  </AppButton>
                )}
              </div>
            ))}
            {transfers.length > 8 && <small>{transfers.length - 8} more transfer(s)</small>}
          </div>
          {reports.length > 0 && (
            <div className="operation-report-list">
              {reports.slice(0, 3).map((report) => (
                <article className="operation-report" key={report.id}>
                  <header>
                    <span className={`status-dot ${report.status}`} />
                    <strong>
                      {formatOperationKind(report.kind)} · {report.status}
                    </strong>
                    {isCancelableReport(report) && (
                      <AppButton
                        className="icon-button subtle"
                        aria-label={`Cancel ${formatOperationKind(report.kind).toLowerCase()} operation`}
                        onClick={() => onCancelOperation(report.id)}
                        title="Cancel operation"
                      >
                        <X />
                      </AppButton>
                    )}
                    {isRetryableReport(report) && (
                      <AppButton
                        className="icon-button subtle"
                        aria-label={`Retry ${formatOperationKind(report.kind).toLowerCase()} operation`}
                        onClick={() => onRetryOperation(report.id)}
                        title="Retry failed operation items"
                      >
                        <RefreshCw />
                      </AppButton>
                    )}
                    <small>{report.summary}</small>
                  </header>
                  {report.details.length > 0 && (
                    <ul>
                      {report.details.slice(0, 8).map((detail) => (
                        <li key={`${report.id}:${detail.key}:${detail.targetKey ?? ""}`}>
                          <span className={`status-dot ${detail.status}`} />
                          <span>
                            {detail.key}
                            {detail.targetKey ? ` -> ${detail.targetKey}` : ""}
                          </span>
                          <small>
                            {formatStatusLabel(detail.status)} · {detail.message}
                          </small>
                          {detail.error?.hint && <small>{detail.error.hint}</small>}
                        </li>
                      ))}
                    </ul>
                  )}
                  {report.details.length > 8 && (
                    <small>{report.details.length - 8} more report item(s)</small>
                  )}
                </article>
              ))}
              {reports.length > 3 && <small>{reports.length - 3} more operation report(s)</small>}
            </div>
          )}
        </>
      )}
    </section>
  );
}

function isCancelableReport(report: OperationReport): boolean {
  return report.status === "queued" || report.status === "running";
}

function isRetryableReport(report: OperationReport): boolean {
  return report.retryable === true;
}

function isCancelableTransfer(transfer: TransferItem): boolean {
  return transfer.status === "queued" || transfer.status === "running";
}

function formatTransferByteProgress(transfer: TransferItem): string {
  if (transfer.bytesTotal === undefined) {
    const verb = transfer.kind === "upload" ? "uploaded" : "downloaded";
    return `${formatBytes(transfer.bytesDone)} ${verb}`;
  }
  return `${formatBytes(transfer.bytesDone)} / ${formatBytes(transfer.bytesTotal)}`;
}

function DiagnosticsPanel({
  onSetOpen,
  state,
  snapshot,
  applyVerboseLoggingSnapshot,
  onStatus,
}: {
  onSetOpen(diagnosticsOpen: boolean): Promise<void>;
  state: AppState;
  snapshot: RendererSnapshot;
  applyVerboseLoggingSnapshot(value: RendererSnapshot): void;
  onStatus(status: string): void;
}): ReactElement {
  if (!state.layout.diagnosticsOpen) {
    return (
      <AppButton
        aria-label="Open diagnostics"
        className="diagnostics-toggle"
        onClick={() => void onSetOpen(true)}
      >
        <TerminalSquare />
      </AppButton>
    );
  }
  return (
    <aside aria-label="Diagnostics" className="diagnostics-panel">
      <header>
        <strong>Diagnostics</strong>
        <AppButton aria-label="Close diagnostics" onClick={() => void onSetOpen(false)}>
          <X />
        </AppButton>
      </header>
      <div className="diagnostics-controls">
        <label>
          <input
            aria-label="Verbose logging"
            checked={snapshot.config.verboseLogging}
            type="checkbox"
            onChange={async (event) => {
              try {
                const next = await api.setVerboseLogging(event.currentTarget.checked);
                applyVerboseLoggingSnapshot(next);
              } catch (error) {
                onStatus(`Verbose logging update failed: ${userActionErrorMessage(error)}`);
              }
            }}
          />
          Verbose logging
        </label>
        <small>
          {snapshot.config.verboseLogging
            ? "Debug log lines are enabled."
            : "Only warnings are written."}
        </small>
      </div>
      <ul aria-label="Diagnostic entries" className="diagnostics-list">
        {snapshot.diagnostics.map((entry) => (
          <li key={entry.id}>
            <article>
              <strong>{entry.operation}</strong>
              <span>{entry.message}</span>
              <dl>
                {entry.endpoint && (
                  <>
                    <dt>Endpoint</dt>
                    <dd>{entry.endpoint}</dd>
                  </>
                )}
                {entry.region && (
                  <>
                    <dt>Region</dt>
                    <dd>{entry.region}</dd>
                  </>
                )}
                {entry.httpStatus !== undefined && (
                  <>
                    <dt>Status</dt>
                    <dd>{entry.httpStatus}</dd>
                  </>
                )}
                {entry.providerRequestId && (
                  <>
                    <dt>Request ID</dt>
                    <dd>{entry.providerRequestId}</dd>
                  </>
                )}
                {entry.durationMs !== undefined && (
                  <>
                    <dt>Duration</dt>
                    <dd>{entry.durationMs} ms</dd>
                  </>
                )}
                {entry.retryCount !== undefined && (
                  <>
                    <dt>Retries</dt>
                    <dd>{entry.retryCount}</dd>
                  </>
                )}
              </dl>
              {entry.raw && <pre>{entry.raw}</pre>}
            </article>
          </li>
        ))}
      </ul>
    </aside>
  );
}

function CommandPalette({
  actions,
  query,
  setQuery,
  onClose,
  onAction,
}: {
  actions: PaletteAction[];
  query: string;
  setQuery(value: string): void;
  onClose(): void;
  onAction(value: string): Promise<void>;
}): ReactElement {
  const inputRef = useRef<HTMLInputElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  useEffect(() => {
    inputRef.current?.focus();
  }, []);
  useEffect(() => {
    setActiveIndex(0);
  }, [query, actions.length]);
  const clampedActiveIndex = actions.length > 0 ? Math.min(activeIndex, actions.length - 1) : 0;
  const activeAction = actions[clampedActiveIndex];
  const resultsId = "command-palette-results";
  const activeActionId = activeAction
    ? `command-palette-result-${clampedActiveIndex.toString()}`
    : undefined;
  function moveActiveResult(direction: 1 | -1): void {
    if (actions.length === 0) {
      return;
    }
    setActiveIndex((current) => (current + direction + actions.length) % actions.length);
  }
  return (
    <div className="modal-backdrop" onMouseDown={onClose} role="presentation">
      <div className="palette" onMouseDown={(event) => event.stopPropagation()} role="presentation">
        <input
          aria-activedescendant={activeActionId}
          aria-controls={resultsId}
          aria-label="Command palette"
          aria-autocomplete="list"
          ref={inputRef}
          value={query}
          onChange={(event) => setQuery(event.currentTarget.value)}
          onKeyDown={(event: KeyboardEvent<HTMLInputElement>) => {
            if (event.key === "Escape") {
              event.preventDefault();
              onClose();
            }
            if (event.key === "ArrowDown") {
              event.preventDefault();
              moveActiveResult(1);
            }
            if (event.key === "ArrowUp") {
              event.preventDefault();
              moveActiveResult(-1);
            }
            if (event.key === "Home" && actions.length > 0) {
              event.preventDefault();
              setActiveIndex(0);
            }
            if (event.key === "End" && actions.length > 0) {
              event.preventDefault();
              setActiveIndex(actions.length - 1);
            }
            if (event.key === "Enter" && activeAction) {
              event.preventDefault();
              void onAction(activeAction.value);
            }
          }}
        />
        <div className="palette-results" id={resultsId} aria-live="polite">
          {actions.length === 0 ? (
            <output className="palette-empty">No matching commands</output>
          ) : (
            actions.map((action, index) => (
              <AppButton
                aria-label={action.label}
                data-active={index === clampedActiveIndex ? "true" : undefined}
                id={`command-palette-result-${index.toString()}`}
                key={action.value}
                onClick={() => void onAction(action.value)}
              >
                {action.label}
              </AppButton>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

function SelectionContextMenu({
  position,
  selectedRows,
  onClose,
  onDownload,
  onDownloadOptions,
  onRename,
  onCopyRemote,
  onDelete,
  onCopyKeys,
  onCopyUris,
  onPreview,
  onTags,
  onMetadata,
  onPresign,
}: {
  position: ContextMenuState;
  selectedRows: ObjectRow[];
  onClose(): void;
  onDownload(): void;
  onDownloadOptions(): void;
  onRename(): void;
  onCopyRemote(): void;
  onDelete(): void;
  onCopyKeys(): void;
  onCopyUris(): void;
  onPreview(key: string): void;
  onTags(key: string): void;
  onMetadata(key: string): void;
  onPresign(key: string): void;
}): ReactElement {
  const singleObject =
    selectedRows.length === 1 && selectedRows[0]?.type !== "prefix" ? selectedRows[0] : undefined;
  const run = (action: () => void) => {
    onClose();
    action();
  };
  return (
    <div
      aria-label="Selection actions"
      className="context-menu"
      onContextMenu={(event) => event.preventDefault()}
      onMouseDown={(event) => event.stopPropagation()}
      role="menu"
      style={{ left: position.x, top: position.y }}
      tabIndex={-1}
    >
      <AppButton role="menuitem" tabIndex={-1} onClick={() => run(onDownload)}>
        <Download />
        Download
      </AppButton>
      <AppButton role="menuitem" tabIndex={-1} onClick={() => run(onDownloadOptions)}>
        <Download />
        Download Options
      </AppButton>
      <AppButton role="menuitem" tabIndex={-1} onClick={() => run(onRename)}>
        <Edit3 />
        Rename or Move
      </AppButton>
      <AppButton role="menuitem" tabIndex={-1} onClick={() => run(onCopyRemote)}>
        <Copy />
        Copy to Prefix
      </AppButton>
      <AppButton role="menuitem" tabIndex={-1} onClick={() => run(onDelete)}>
        <Trash2 />
        Delete
      </AppButton>
      <hr />
      <AppButton role="menuitem" tabIndex={-1} onClick={() => run(onCopyKeys)}>
        <KeyRound />
        Copy Keys
      </AppButton>
      <AppButton role="menuitem" tabIndex={-1} onClick={() => run(onCopyUris)}>
        <Link />
        Copy S3 URIs
      </AppButton>
      {singleObject && (
        <>
          <hr />
          <AppButton
            role="menuitem"
            tabIndex={-1}
            onClick={() => run(() => onPreview(singleObject.key))}
          >
            <File />
            Preview
          </AppButton>
          <AppButton
            role="menuitem"
            tabIndex={-1}
            onClick={() => run(() => onTags(singleObject.key))}
          >
            <Tags />
            Edit Tags
          </AppButton>
          <AppButton
            role="menuitem"
            tabIndex={-1}
            onClick={() => run(() => onMetadata(singleObject.key))}
          >
            <Braces />
            Edit Metadata
          </AppButton>
          <AppButton
            role="menuitem"
            tabIndex={-1}
            onClick={() => run(() => onPresign(singleObject.key))}
          >
            <Link />
            Create Presigned URL
          </AppButton>
        </>
      )}
    </div>
  );
}

function BucketContextMenu({
  position,
  onClose,
  onOpen,
  onOpenNewTab,
  onCopyName,
  onDelete,
}: {
  position: BucketContextMenuState;
  onClose(): void;
  onOpen(): void;
  onOpenNewTab(): void;
  onCopyName(): void;
  onDelete(): void;
}): ReactElement {
  const deleteLabel = isLocalPinnedBucketRemoval(position.bucket)
    ? "Remove Pinned Bucket"
    : "Delete Bucket";
  const run = (action: () => void) => {
    onClose();
    action();
  };
  return (
    <div
      aria-label="Bucket actions"
      className="context-menu"
      onContextMenu={(event) => event.preventDefault()}
      onMouseDown={(event) => event.stopPropagation()}
      role="menu"
      style={{ left: position.x, top: position.y }}
      tabIndex={-1}
    >
      <AppButton role="menuitem" tabIndex={-1} onClick={() => run(onOpen)}>
        <FolderOpen />
        Open Bucket
      </AppButton>
      <AppButton role="menuitem" tabIndex={-1} onClick={() => run(onOpenNewTab)}>
        <Plus />
        Open in New Tab
      </AppButton>
      <AppButton role="menuitem" tabIndex={-1} onClick={() => run(onCopyName)}>
        <Copy />
        Copy Bucket Name
      </AppButton>
      <AppButton role="menuitem" tabIndex={-1} onClick={() => run(onDelete)}>
        <Trash2 />
        {deleteLabel}
      </AppButton>
    </div>
  );
}

function buildPaletteActions(input: {
  buckets: BucketSummary[];
  includeJumpAction: boolean;
  importAvailable: boolean;
  query: string;
  selectedRows: ObjectRow[];
  snapshot: RendererSnapshot;
  tab?: BrowseTabState;
}): PaletteAction[] {
  const staticActions: PaletteAction[] = [
    { value: "refresh", label: "Refresh" },
    { value: "new-tab", label: "New Tab" },
    ...(input.tab ? [{ value: "close-tab", label: "Close Tab" }] : []),
    ...(input.tab?.connectionId ? [{ value: "focus-path", label: "Focus Path Bar" }] : []),
    { value: "new-connection", label: "New Connection" },
    ...(input.tab?.connectionId
      ? [
          { value: "edit-active-connection", label: "Edit Active Connection" },
          { value: "test-active-connection", label: "Test Active Connection" },
          { value: "add-manual-bucket", label: "Add Manual Bucket" },
          { value: "refresh-buckets", label: "Refresh Buckets" },
        ]
      : []),
    ...(input.importAvailable
      ? [{ value: "import-connections", label: "Import Connections" }]
      : []),
    { value: "toggle-inspector", label: "Toggle Inspector" },
    { value: "toggle-transfers", label: "Toggle Transfers" },
    { value: "cycle-theme", label: "Cycle Theme" },
    input.snapshot.state.layout.diagnosticsOpen
      ? { value: "close-diagnostics", label: "Close Diagnostics" }
      : { value: "open-diagnostics", label: "Open Diagnostics" },
    { value: "select-all", label: "Select All Loaded" },
    ...(input.tab?.connectionId && input.tab.bucket
      ? [{ value: "upload", label: "Upload Files or Folders" }]
      : []),
  ];
  const singleObject =
    input.selectedRows.length === 1 && input.selectedRows[0]?.type !== "prefix"
      ? input.selectedRows[0]
      : undefined;
  const selectionActions: PaletteAction[] =
    input.selectedRows.length > 0
      ? [
          { value: "download", label: "Download Selection" },
          { value: "download-options", label: "Download Options" },
          { value: "copy-key", label: "Copy Keys" },
          { value: "copy-uri", label: "Copy S3 URIs" },
          { value: "copy-selection", label: "Copy Selection to Prefix" },
          { value: "delete-selection", label: "Delete Selection" },
          { value: "rename-selection", label: "Rename or Move Selection" },
          ...(singleObject
            ? [
                { value: "preview-object", label: "Preview Object" },
                { value: "edit-tags", label: "Edit Tags" },
                { value: "edit-metadata", label: "Edit Metadata" },
                { value: "presign-object", label: "Create Presigned URL" },
              ]
            : []),
        ]
      : [];
  const connectionActions = input.snapshot.config.connections.map((connection) => ({
    value: `connection:${connection.id}`,
    label: `Switch Connection: ${connection.displayName}`,
  }));
  const bucketActions = input.buckets.map((bucket) => ({
    value: `bucket:${bucket.name}`,
    label: `Open Bucket: ${bucket.name}`,
  }));
  const query = input.query.trim();
  const queryLower = query.toLowerCase();
  const filtered = [
    ...staticActions,
    ...selectionActions,
    ...connectionActions,
    ...bucketActions,
  ].filter((action) => action.label.toLowerCase().includes(queryLower));
  const actions = queryLower
    ? filtered
    : [...staticActions, ...selectionActions, ...connectionActions, ...bucketActions];
  if (input.includeJumpAction && query && input.tab?.connectionId && input.tab.bucket) {
    actions.push({ value: `jump:${query}`, label: `Jump to Path: ${query}` });
  }
  return actions;
}

function connectionStatusSummary(
  connection: ConnectionMetadata,
  status: ConnectionMetadata["status"] = connection.status,
): string {
  return `${connection.maskedAccessKeyId || connection.provider} · ${status}`;
}

function connectionProviderSummary(connection: ConnectionMetadata): string {
  const providerName = getProviderTemplate(connection.provider).name;
  return connection.region ? `${providerName} · ${connection.region}` : providerName;
}

function providerDisplayName(provider: ConnectionMetadata["provider"]): string {
  return getProviderTemplate(provider).name;
}

function formatConnectionCount(count: number): string {
  return count === 1 ? "1 connection" : `${count.toLocaleString()} connections`;
}

function formatBucketCount(count: number): string {
  return count === 1 ? "1 bucket" : `${count.toLocaleString()} buckets`;
}

function connectionErrorDetail(
  connection: ConnectionMetadata,
  status: ConnectionMetadata["status"] = connection.status,
): string | undefined {
  if (status !== "error") {
    return undefined;
  }
  return connection.lastValidation?.error?.message ?? connection.lastValidation?.message;
}

function bucketStatusSummary(bucket: BucketSummary): string {
  const parts = [bucket.manuallyPinned ? "pinned" : undefined, bucket.status, bucket.region].filter(
    Boolean,
  );
  return parts.join(" · ");
}

function bucketErrorDetail(bucket: BucketSummary): string | undefined {
  if (bucket.status !== "error") {
    return undefined;
  }
  return bucket.error?.message;
}

function isLocalPinnedBucketRemoval(bucket: BucketSummary): boolean {
  return bucket.manuallyPinned && bucket.status !== "verified";
}

function isImportCapabilityWarning(message: string): boolean {
  return (
    /import/iu.test(message) &&
    /(?:aws cli|rclone|source|file)/iu.test(message) &&
    /(?:unreadable|absent|unavailable)/iu.test(message)
  );
}

function isSecretStorageCapabilityWarning(message: string): boolean {
  return /(?:secret service|keyring|plaintext fallback)/iu.test(message);
}

function isSetupOnlyCapabilityWarning(message: string): boolean {
  return isImportCapabilityWarning(message) || isSecretStorageCapabilityWarning(message);
}

function bucketDiscoveryErrorMessage(error: unknown): string {
  return (
    normalizedProviderError(error)?.message ??
    (error instanceof Error ? error.message : "Bucket discovery failed.")
  );
}

function boundedPresignExpiry(value: number): number {
  if (!Number.isFinite(value)) {
    return DEFAULT_PRESIGN_SECONDS;
  }
  return Math.max(1, Math.min(Math.floor(value), MAX_SIGV4_PRESIGN_SECONDS));
}

function DialogRenderer(props: {
  dialog: DialogState;
  importAvailable: boolean;
  importUnavailableMessage: string;
  setDialog(value: DialogState): void;
  selectedRows: ObjectRow[];
  currentPrefix: string;
  connection?: ConnectionMetadata;
  connectionRemovalSource?: ConnectionSelectionSource;
  saveConnection(event: FormEvent<HTMLFormElement>): Promise<void>;
  confirmDelete(): Promise<void>;
  confirmRename(): Promise<void>;
  confirmTags(): Promise<void>;
  confirmMetadata(): Promise<void>;
  confirmPresign(): Promise<void>;
  copyPresignedUrl(url: string): void;
  chooseDownloadFileDestination(): Promise<void>;
  chooseDownloadDestination(): Promise<void>;
  confirmDownload(): Promise<void>;
  confirmUpload(): Promise<void>;
  confirmLoadAll(): Promise<void>;
  confirmRowSoftCeiling(): Promise<void>;
  confirmRegionAdoption(): Promise<void>;
  confirmRemoveConnection(): Promise<void>;
  confirmDeleteBucket(): Promise<void>;
  importCandidate(candidate: ImportCandidate, acceptedHttpWarning?: boolean): Promise<void>;
  loadImportCandidates(): Promise<void>;
  saveManualBucket(openAfterSave?: boolean): Promise<void>;
  testConnection(connection?: ConnectionMetadata): Promise<void>;
}): ReactElement | null {
  const { dialog, setDialog } = props;
  useEffect(() => {
    if (dialog.kind === "none") {
      return undefined;
    }
    const closeOnEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setDialog({ kind: "none" });
      }
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [dialog.kind, setDialog]);
  if (dialog.kind === "none") {
    return null;
  }
  const dialogLabel = dialogAccessibleName(dialog);
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          setDialog({ kind: "none" });
        }
      }}
      role="presentation"
    >
      <dialog
        aria-label={`${dialogLabel} dialog`}
        aria-modal="true"
        className={dialog.kind === "connection" ? "modal connection-modal" : "modal"}
        open
      >
        <AppButton
          aria-label="Close dialog"
          className="modal-close"
          onClick={() => setDialog({ kind: "none" })}
        >
          <X />
        </AppButton>
        {dialog.kind === "connection" && (
          <ConnectionForm
            connection={dialog.connection}
            importAvailable={props.importAvailable}
            importCandidates={dialog.importCandidates}
            importError={dialog.importError}
            importHttpWarningCandidate={dialog.importHttpWarningCandidate}
            importLoading={dialog.importLoading ?? false}
            importUnavailableMessage={props.importUnavailableMessage}
            importingCandidateId={dialog.importingCandidateId}
            testing={dialog.testing ?? false}
            validation={dialog.validation}
            onAcceptImportHttpWarning={(candidate) => props.importCandidate(candidate, true)}
            onImportCandidate={(candidate) => props.importCandidate(candidate)}
            onLoadImports={props.loadImportCandidates}
            onSubmit={props.saveConnection}
            onTest={() => props.testConnection(dialog.connection)}
            onRemove={(connection) =>
              setDialog({
                kind: "confirm-remove-connection",
                connection,
                source: props.connectionRemovalSource,
              })
            }
          />
        )}
        {dialog.kind === "confirm-remove-connection" && (
          <div className="dialog-stack">
            <h2>Remove Connection</h2>
            <p>
              Remove {dialog.connection.displayName}? Its stored secret will be deleted from this
              app.
            </p>
            <div className="dialog-actions">
              <AppButton
                aria-label="Cancel remove connection"
                onClick={() => setDialog({ kind: "none" })}
              >
                <X />
                Cancel
              </AppButton>
              <AppButton
                aria-label="Confirm remove connection"
                className="danger-button"
                onClick={() => void props.confirmRemoveConnection()}
              >
                <Trash2 />
                Remove
              </AppButton>
            </div>
          </div>
        )}
        {dialog.kind === "confirm-delete-bucket" && (
          <div className="dialog-stack">
            <h2>
              {isLocalPinnedBucketRemoval(dialog.bucket) ? "Remove Pinned Bucket" : "Delete Bucket"}
            </h2>
            {isLocalPinnedBucketRemoval(dialog.bucket) ? (
              <p>Remove pinned bucket {dialog.bucket.name} from this connection?</p>
            ) : (
              <p>
                Delete bucket {dialog.bucket.name}? The bucket must be empty before the provider
                will delete it.
              </p>
            )}
            <p className="danger">
              {isLocalPinnedBucketRemoval(dialog.bucket)
                ? "This only removes the local pin."
                : "This cannot be undone."}{" "}
              Type {dialog.bucket.name} to confirm.
            </p>
            <input
              aria-label="Typed bucket delete confirmation"
              value={dialog.typed}
              onChange={(event) => setDialog({ ...dialog, typed: event.currentTarget.value })}
              onKeyDown={(event) => {
                if (isDialogSubmitEvent(event) && !isDeleteBucketDisabled(dialog)) {
                  event.preventDefault();
                  void props.confirmDeleteBucket();
                }
              }}
            />
            <div className="dialog-actions">
              <AppButton
                aria-label="Cancel delete bucket"
                onClick={() => setDialog({ kind: "none" })}
              >
                <X />
                Cancel
              </AppButton>
              <AppButton
                aria-label={
                  isLocalPinnedBucketRemoval(dialog.bucket)
                    ? "Confirm remove pinned bucket"
                    : "Confirm delete bucket"
                }
                className="danger-button"
                disabled={isDeleteBucketDisabled(dialog)}
                onClick={() => void props.confirmDeleteBucket()}
              >
                <Trash2 />
                {isLocalPinnedBucketRemoval(dialog.bucket) ? "Remove Pin" : "Delete Bucket"}
              </AppButton>
            </div>
          </div>
        )}
        {dialog.kind === "manual-bucket" && (
          <div className="dialog-stack">
            <h2>Manual Bucket</h2>
            <p>Pin a bucket when bucket discovery is blocked or incomplete.</p>
            <input
              aria-label="Manual bucket name"
              value={dialog.bucket}
              onChange={(event) => setDialog({ ...dialog, bucket: event.currentTarget.value })}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  void props.saveManualBucket(true);
                }
              }}
              placeholder="bucket-name"
            />
            <div className="dialog-actions">
              <AppButton
                aria-label="Save manual bucket"
                disabled={!normalizeManualBucketName(dialog.bucket)}
                onClick={() => void props.saveManualBucket(false)}
              >
                <Check />
                Save
              </AppButton>
              <AppButton
                aria-label="Save and open manual bucket"
                disabled={!normalizeManualBucketName(dialog.bucket)}
                onClick={() => void props.saveManualBucket(true)}
              >
                <FolderOpen />
                Save and Open
              </AppButton>
            </div>
          </div>
        )}
        {dialog.kind === "confirm-delete" && (
          <div className="dialog-stack">
            <h2>Delete</h2>
            <p>{dialog.plan.message}</p>
            {dialog.plan.versioningWarning && (
              <p className="danger">{dialog.plan.versioningWarning}</p>
            )}
            <ul>
              {dialog.plan.examples.map((key) => (
                <li key={key}>{key}</li>
              ))}
            </ul>
            {dialog.plan.level === "typed" && (
              <input
                aria-label="Typed delete confirmation"
                value={dialog.typed}
                onChange={(event) => setDialog({ ...dialog, typed: event.currentTarget.value })}
                onKeyDown={(event) => {
                  if (isDialogSubmitEvent(event) && !isConfirmDeleteDisabled(dialog)) {
                    event.preventDefault();
                    void props.confirmDelete();
                  }
                }}
              />
            )}
            <AppButton
              aria-label="Confirm delete"
              className="danger-button"
              disabled={isConfirmDeleteDisabled(dialog)}
              onClick={() => void props.confirmDelete()}
            >
              <Trash2 />
              Delete
            </AppButton>
          </div>
        )}
        {dialog.kind === "download" && (
          <div className="dialog-stack">
            <h2>Download</h2>
            <p>
              {dialog.keys.length + dialog.prefixes.length} selected item(s). Prefix downloads
              preserve the directory tree under the destination.
            </p>
            {dialog.prefixes.length > 0 && (
              <p>
                Prefix objects are discovered as the download runs; the total is still being
                discovered until enumeration finishes.
              </p>
            )}
            <div className="download-path-row">
              <input
                aria-label="Download destination"
                value={dialog.destination}
                onChange={(event) =>
                  setDialog({ ...dialog, destination: event.currentTarget.value })
                }
                placeholder="Choose a download directory"
              />
              <AppButton
                aria-label="Choose download destination"
                onClick={() => void props.chooseDownloadDestination()}
              >
                Browse
              </AppButton>
              {dialog.keys.length === 1 && dialog.prefixes.length === 0 && (
                <AppButton
                  aria-label="Choose exact download file"
                  onClick={() => void props.chooseDownloadFileDestination()}
                >
                  Save as file
                </AppButton>
              )}
            </div>
            {dialog.destinationKind === "file" && <small>Exact file path selected.</small>}
            <select
              aria-label="Local conflict policy"
              value={dialog.conflictPolicy}
              onChange={(event) =>
                setDialog({
                  ...dialog,
                  conflictPolicy: event.currentTarget.value as Exclude<ConflictPolicy, "ask">,
                })
              }
            >
              <option value="rename">Rename conflicting files</option>
              <option value="overwrite">Overwrite conflicting files</option>
              <option value="skip">Skip conflicting files</option>
              <option value="cancel">Cancel conflicting files</option>
            </select>
            {dialog.destinationKind === "directory" && (
              <label>
                <input
                  aria-label="Remember as default download directory"
                  checked={dialog.rememberDefault}
                  type="checkbox"
                  onChange={(event) =>
                    setDialog({ ...dialog, rememberDefault: event.currentTarget.checked })
                  }
                />
                Remember as default download directory
              </label>
            )}
            <label>
              <input
                aria-label="Always ask for download destination"
                checked={dialog.alwaysAsk}
                type="checkbox"
                onChange={(event) =>
                  setDialog({ ...dialog, alwaysAsk: event.currentTarget.checked })
                }
              />
              Always ask before downloads
            </label>
            <AppButton aria-label="Start download" onClick={() => void props.confirmDownload()}>
              <Download />
              Start
            </AppButton>
          </div>
        )}
        {dialog.kind === "upload" && (
          <div className="dialog-stack">
            <h2>Upload</h2>
            <p>
              Upload {pluralize(dialog.paths.length, "local item")} to {dialog.source.bucket}
              {dialog.prefix ? ` under ${dialog.prefix}` : ""}.
            </p>
            <ul>
              {dialog.paths.slice(0, 6).map((path, index) => (
                <li key={`${index}:${path}`}>{path}</li>
              ))}
              {dialog.paths.length > 6 && <li>{dialog.paths.length - 6} more item(s)</li>}
            </ul>
            <select
              aria-label="Remote conflict policy"
              value={dialog.conflictPolicy}
              onChange={(event) =>
                setDialog({
                  ...dialog,
                  conflictPolicy: event.currentTarget.value as UploadRequest["conflictPolicy"],
                })
              }
            >
              <option value="overwrite">Overwrite remote objects</option>
              <option value="skip">Skip remote objects</option>
              <option value="cancel">Cancel conflicting uploads</option>
            </select>
            <AppButton aria-label="Start upload" onClick={() => void props.confirmUpload()}>
              <Upload />
              Start
            </AppButton>
          </div>
        )}
        {dialog.kind === "load-all" && (
          <div className="dialog-stack">
            <h2>{loadAllDialogTitle(dialog.reason)}</h2>
            <p>
              {dialog.loadedCount.toLocaleString()} rows are loaded, and this prefix may contain
              more. {dialog.estimate.message}
            </p>
            {dialog.filterText && (
              <p>
                Current filter: <strong>{dialog.filterText}</strong>
              </p>
            )}
            <AppButton
              aria-label={loadAllConfirmLabel(dialog.reason)}
              onClick={() => void props.confirmLoadAll()}
            >
              <ListFilter />
              {loadAllConfirmLabel(dialog.reason)}
            </AppButton>
          </div>
        )}
        {dialog.kind === "row-ceiling" && (
          <div className="dialog-stack">
            <h2>Row Soft Ceiling</h2>
            <p>
              {dialog.loadedCount.toLocaleString()} rows are loaded and more rows are available.
              Continuing may use substantial memory.
            </p>
            <label>
              New row ceiling
              <input
                aria-label="New row soft ceiling"
                min={dialog.loadedCount}
                type="number"
                value={dialog.nextCeiling}
                onChange={(event) =>
                  setDialog({ ...dialog, nextCeiling: Number(event.currentTarget.value) })
                }
              />
            </label>
            <AppButton
              aria-label="Raise row soft ceiling"
              disabled={!isValidRowSoftCeiling(dialog)}
              onClick={() => void props.confirmRowSoftCeiling()}
            >
              <Check />
              Raise ceiling
            </AppButton>
            <AppButton
              aria-label="Keep row soft ceiling"
              onClick={() => setDialog({ kind: "none" })}
            >
              Stop
            </AppButton>
          </div>
        )}
        {dialog.kind === "region-mismatch" && (
          <div className="dialog-stack">
            <h2>Bucket Region</h2>
            <p>
              {dialog.bucket} is configured for {dialog.currentRegion ?? "the current region"}, but
              the provider reports {dialog.correctRegion}. Use and remember that region for this
              bucket?
            </p>
            <AppButton
              aria-label="Use detected bucket region"
              onClick={() => void props.confirmRegionAdoption()}
            >
              <Check />
              Use {dialog.correctRegion}
            </AppButton>
          </div>
        )}
        {dialog.kind === "rename" &&
          (() => {
            const singleObject = singleObjectRenameRow(dialog);
            if (singleObject) {
              return (
                <div className="dialog-stack rename-file-dialog">
                  <h2>Rename File</h2>
                  <dl className="rename-file-summary">
                    <dt>Current key</dt>
                    <dd>{singleObject.key}</dd>
                    <dt>Folder</dt>
                    <dd>{dialog.source.prefix || "Bucket root"}</dd>
                  </dl>
                  <label className="rename-file-field">
                    <span>New name</span>
                    <input
                      aria-label="New file name"
                      autoFocus
                      value={dialog.singleObjectName ?? ""}
                      onChange={(event) =>
                        setDialog({ ...dialog, singleObjectName: event.currentTarget.value })
                      }
                      onKeyDown={(event) => {
                        if (isDialogSubmitEvent(event) && !isRenameDisabled(dialog)) {
                          event.preventDefault();
                          void props.confirmRename();
                        }
                      }}
                    />
                  </label>
                  <select
                    aria-label="Remote conflict policy"
                    value={dialog.remoteConflictPolicy}
                    onChange={(event) =>
                      setDialog({
                        ...dialog,
                        remoteConflictPolicy: event.currentTarget.value as RemoteConflictPolicy,
                      })
                    }
                  >
                    <option value="cancel">Cancel if the name exists</option>
                    <option value="skip">Skip if the name exists</option>
                    <option value="overwrite">Overwrite existing object</option>
                  </select>
                  {dialog.remoteConflictPolicy === "overwrite" && (
                    <div className="danger">
                      <p>Overwrite policy may replace this object:</p>
                      <ul>
                        <li>{singleObjectRenameDestinationKey(dialog, singleObject)}</li>
                      </ul>
                    </div>
                  )}
                  <AppButton
                    aria-label="Rename file"
                    disabled={isRenameDisabled(dialog)}
                    onClick={() => void props.confirmRename()}
                  >
                    <Check />
                    Rename
                  </AppButton>
                </div>
              );
            }
            return (
              <div className="dialog-stack">
                <h2>{dialog.operation === "copy" ? "Copy" : "Rename / Move"}</h2>
                <input
                  aria-label="Destination bucket"
                  value={dialog.destinationBucket}
                  onChange={(event) =>
                    setDialog({ ...dialog, destinationBucket: event.currentTarget.value })
                  }
                />
                <input
                  aria-label="Destination prefix"
                  value={dialog.destinationPrefix}
                  onChange={(event) =>
                    setDialog({ ...dialog, destinationPrefix: event.currentTarget.value })
                  }
                />
                <select
                  aria-label="Remote conflict policy"
                  value={dialog.remoteConflictPolicy}
                  onChange={(event) =>
                    setDialog({
                      ...dialog,
                      remoteConflictPolicy: event.currentTarget.value as RemoteConflictPolicy,
                    })
                  }
                >
                  <option value="cancel">Cancel if a destination exists</option>
                  <option value="skip">Skip existing destinations</option>
                  <option value="overwrite">Overwrite existing destinations</option>
                </select>
                {dialog.operation === "copy" ? (
                  <p>
                    S3 copy leaves originals in place. Partial failure may leave only some
                    destination objects copied. Destination conflicts use the batch policy above.
                  </p>
                ) : (
                  <p>
                    S3 move is copy followed by delete. Originals are deleted only after their copy
                    succeeds. This is not atomic; partial failure may leave data in both the source
                    and destination. Destination conflicts use the batch policy above.
                  </p>
                )}
                {dialog.remoteConflictPolicy === "overwrite" && (
                  <div className="danger">
                    <p>
                      Overwrite policy may replace existing destination objects in{" "}
                      {dialog.destinationBucket || "the current bucket"}.
                    </p>
                    <ul>
                      {renameOverwriteExamples(
                        dialog.rows,
                        dialog.destinationPrefix,
                        dialog.source.prefix,
                      ).map((target) => (
                        <li key={target}>{target}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {dialog.typedValue && (
                  <>
                    <p className="danger">
                      Recursive prefix {dialog.operation === "copy" ? "copies" : "moves"} enumerate
                      objects as the operation runs; the total is still being discovered. Type{" "}
                      {dialog.typedTarget === "bucket"
                        ? "the bucket name"
                        : "the exact source prefix"}{" "}
                      before starting.
                    </p>
                    <input
                      aria-label="Typed rename confirmation"
                      value={dialog.typed}
                      onChange={(event) =>
                        setDialog({ ...dialog, typed: event.currentTarget.value })
                      }
                      onKeyDown={(event) => {
                        if (isDialogSubmitEvent(event) && !isRenameDisabled(dialog)) {
                          event.preventDefault();
                          void props.confirmRename();
                        }
                      }}
                    />
                  </>
                )}
                <AppButton
                  aria-label={dialog.operation === "copy" ? "Start copy" : "Start rename or move"}
                  disabled={isRenameDisabled(dialog)}
                  onClick={() => void props.confirmRename()}
                >
                  <Check />
                  Start
                </AppButton>
              </div>
            );
          })()}
        {dialog.kind === "tags" && (
          <TextAreaDialog
            title="Tags"
            description="Tags are written in place with S3 object tagging. This does not rewrite the object or change the ETag."
            value={dialog.tags}
            warnings={tagDialogWarnings(dialog.tags)}
            onChange={(tags) => setDialog({ ...dialog, tags })}
            onConfirm={props.confirmTags}
          />
        )}
        {dialog.kind === "metadata" && (
          <div className="dialog-stack">
            <h2>Metadata Rewrite</h2>
            <input
              aria-label="Content type"
              value={dialog.contentType}
              onChange={(event) => setDialog({ ...dialog, contentType: event.currentTarget.value })}
            />
            <input
              aria-label="Content disposition"
              value={dialog.contentDisposition}
              onChange={(event) =>
                setDialog({ ...dialog, contentDisposition: event.currentTarget.value })
              }
            />
            <input
              aria-label="Content encoding"
              value={dialog.contentEncoding}
              onChange={(event) =>
                setDialog({ ...dialog, contentEncoding: event.currentTarget.value })
              }
            />
            <input
              aria-label="Cache control"
              value={dialog.cacheControl}
              onChange={(event) =>
                setDialog({ ...dialog, cacheControl: event.currentTarget.value })
              }
            />
            <textarea
              aria-label="User metadata"
              value={dialog.userMetadata}
              onChange={(event) =>
                setDialog({ ...dialog, userMetadata: event.currentTarget.value })
              }
            />
            {metadataDialogWarnings(dialog).map((warning) => (
              <p className="danger" key={warning}>
                {warning}
              </p>
            ))}
            <AppButton
              aria-label="Confirm metadata rewrite"
              disabled={
                Boolean(metadataRewriteRestoreWarning(dialog.storageClass)) ||
                metadataDialogHasInvalidUserMetadata(dialog) ||
                metadataDialogHasDuplicateUserMetadata(dialog) ||
                !metadataDialogHasChanges(dialog)
              }
              onClick={() => void props.confirmMetadata()}
            >
              <Check />
              Rewrite
            </AppButton>
          </div>
        )}
        {dialog.kind === "presign" && (
          <div className="dialog-stack">
            <h2>Presigned GET</h2>
            <input
              aria-label="Expiration seconds"
              max={MAX_SIGV4_PRESIGN_SECONDS}
              min={1}
              step={1}
              type="number"
              value={Number.isFinite(dialog.expires) ? dialog.expires : ""}
              onChange={(event) => {
                const value = event.currentTarget.value;
                setDialog({ ...dialog, expires: value === "" ? Number.NaN : Number(value) });
              }}
            />
            <input
              aria-label="Download filename"
              value={dialog.filename}
              onChange={(event) => setDialog({ ...dialog, filename: event.currentTarget.value })}
            />
            <AppButton
              aria-label="Generate presigned URL"
              onClick={() => void props.confirmPresign()}
            >
              <KeyRound />
              Generate
            </AppButton>
            {dialog.result && (
              <>
                <dl className="result-summary">
                  <dt>Effective expiry</dt>
                  <dd>{dialog.result.expiresInSeconds.toLocaleString()} seconds</dd>
                </dl>
                <textarea aria-label="Presigned URL" readOnly value={dialog.result.url} />
                <AppButton
                  aria-label="Copy presigned URL"
                  onClick={() => props.copyPresignedUrl(dialog.result?.url ?? "")}
                >
                  <Link />
                  Copy URL
                </AppButton>
                {dialog.result.warnings.map((warning) => (
                  <p className="danger" key={warning}>
                    {warning}
                  </p>
                ))}
              </>
            )}
          </div>
        )}
      </dialog>
    </div>
  );
}

function dialogAccessibleName(dialog: Exclude<DialogState, { kind: "none" }>): string {
  switch (dialog.kind) {
    case "connection":
      return dialog.connection ? "Connection" : "New Connection";
    case "confirm-remove-connection":
      return "Remove Connection";
    case "confirm-delete-bucket":
      return isLocalPinnedBucketRemoval(dialog.bucket) ? "Remove Pinned Bucket" : "Delete Bucket";
    case "manual-bucket":
      return "Manual Bucket";
    case "confirm-delete":
      return "Delete";
    case "rename":
      return singleObjectRenameRow(dialog)
        ? "Rename File"
        : dialog.operation === "copy"
          ? "Copy"
          : "Rename / Move";
    case "tags":
      return "Tags";
    case "metadata":
      return "Metadata Rewrite";
    case "presign":
      return "Presigned GET";
    case "download":
      return "Download";
    case "upload":
      return "Upload";
    case "load-all":
      return loadAllDialogTitle(dialog.reason);
    case "row-ceiling":
      return "Row Soft Ceiling";
    case "region-mismatch":
      return "Bucket Region";
  }
}

function loadAllDialogTitle(reason: "filter" | "manual" | "sort"): string {
  if (reason === "filter") {
    return "Load All and Filter";
  }
  if (reason === "sort") {
    return "Load All and Sort";
  }
  return "Load All Rows";
}

function loadAllConfirmLabel(reason: "filter" | "manual" | "sort"): string {
  if (reason === "filter") {
    return "Load all and filter";
  }
  if (reason === "sort") {
    return "Load all and sort";
  }
  return "Load all rows";
}

function suggestedRowSoftCeiling(loadedCount: number, ceiling: number): number {
  return Math.max(loadedCount + 1000, ceiling + 1000, ceiling * 2);
}

function isValidRowSoftCeiling(dialog: Extract<DialogState, { kind: "row-ceiling" }>): boolean {
  return (
    Number.isFinite(dialog.nextCeiling) &&
    dialog.nextCeiling > dialog.ceiling &&
    dialog.nextCeiling >= dialog.loadedCount
  );
}

function isConfirmDeleteDisabled(
  dialog: Extract<DialogState, { kind: "confirm-delete" }>,
): boolean {
  return dialog.plan.level === "typed" && dialog.typed !== dialog.plan.typedValue;
}

function isDeleteBucketDisabled(
  dialog: Extract<DialogState, { kind: "confirm-delete-bucket" }>,
): boolean {
  return dialog.typed !== dialog.bucket.name;
}

function isRenameDisabled(dialog: Extract<DialogState, { kind: "rename" }>): boolean {
  const singleObject = singleObjectRenameRow(dialog);
  if (singleObject) {
    const nextName = dialog.singleObjectName ?? "";
    return (
      nextName.length === 0 ||
      ((dialog.destinationBucket || dialog.source.bucket) === dialog.source.bucket &&
        singleObjectRenameDestinationKey(dialog, singleObject) === singleObject.key)
    );
  }
  return Boolean(dialog.typedValue && dialog.typed !== dialog.typedValue);
}

function singleObjectRenameRow(
  dialog: Extract<DialogState, { kind: "rename" }>,
): ObjectRow | undefined {
  const row = dialog.rows[0];
  return dialog.operation === "move" &&
    dialog.rows.length === 1 &&
    row?.type === "object" &&
    dialog.singleObjectName !== undefined
    ? row
    : undefined;
}

function singleObjectRenameDefaultName(row: ObjectRow, currentPrefix: string): string {
  if (currentPrefix && row.key.startsWith(currentPrefix)) {
    const relativeName = row.key.slice(currentPrefix.length);
    if (relativeName) {
      return relativeName;
    }
  }
  return row.displayName || row.key;
}

function singleObjectRenameDestinationKey(
  dialog: Extract<DialogState, { kind: "rename" }>,
  row: ObjectRow,
): string {
  const name = dialog.singleObjectName ?? singleObjectRenameDefaultName(row, dialog.source.prefix);
  return `${dialog.source.prefix}${name}`;
}

function singleObjectRenamePlan(
  dialog: Extract<DialogState, { kind: "rename" }>,
): RenamePlan | undefined {
  const row = singleObjectRenameRow(dialog);
  if (!row) {
    return undefined;
  }
  const destinationKey = singleObjectRenameDestinationKey(dialog, row);
  return {
    operation: "move",
    sourceBucket: dialog.source.bucket,
    destinationBucket: dialog.destinationBucket || dialog.source.bucket,
    destinationPrefix: dialog.source.prefix,
    remoteConflictPolicy: dialog.remoteConflictPolicy,
    items: [
      {
        sourceKey: row.key,
        destinationKey,
        size: row.size,
        deleteOriginalAfterCopy: true,
      },
    ],
    prefixItems: [],
    requiresMultipartCopy: (row.size ?? 0) > SINGLE_COPY_LIMIT_BYTES,
    warning:
      "S3 rename is copy followed by delete. The original is deleted only after its copy succeeds; partial failure may leave data in both places.",
  };
}

function renamedObjectRow(row: ObjectRow, destinationKey: string, prefix: string): ObjectRow {
  return {
    ...makeObjectRow({
      key: destinationKey,
      prefix,
      type: row.type,
      size: row.size,
      lastModified: row.lastModified,
      etag: row.etag,
      storageClass: row.storageClass,
      contentType: row.contentType,
    }),
    selected: row.selected,
  };
}

function isDialogSubmitEvent(event: KeyboardEvent<HTMLInputElement>): boolean {
  return (
    event.key === "Enter" && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey
  );
}

function renameOverwriteExamples(
  rows: ObjectRow[],
  destinationPrefix: string,
  currentPrefix: string,
): string[] {
  const examples = rows.slice(0, 3).map((row) => {
    if (row.type === "prefix") {
      return `prefix ${renameDestinationKeyForRow(row, destinationPrefix, currentPrefix)}`;
    }
    return renameDestinationKeyForRow(row, destinationPrefix, currentPrefix);
  });
  const hiddenCount = rows.length - examples.length;
  return hiddenCount > 0
    ? [...examples, `${hiddenCount.toLocaleString()} more target(s)`]
    : examples;
}

function ConnectionForm({
  connection,
  importAvailable,
  importCandidates,
  importError,
  importHttpWarningCandidate,
  importLoading,
  importUnavailableMessage,
  importingCandidateId,
  testing,
  validation,
  onAcceptImportHttpWarning,
  onImportCandidate,
  onLoadImports,
  onSubmit,
  onTest,
  onRemove,
}: {
  connection?: ConnectionMetadata;
  importAvailable: boolean;
  importCandidates?: ImportCandidate[];
  importError?: string;
  importHttpWarningCandidate?: ImportCandidate;
  importLoading: boolean;
  importUnavailableMessage: string;
  importingCandidateId?: string;
  testing: boolean;
  validation?: ValidationResult;
  onAcceptImportHttpWarning(candidate: ImportCandidate): Promise<void>;
  onImportCandidate(candidate: ImportCandidate): Promise<void>;
  onLoadImports(): Promise<void>;
  onSubmit(event: FormEvent<HTMLFormElement>): Promise<void>;
  onTest(): Promise<void>;
  onRemove(connection: ConnectionMetadata): void;
}): ReactElement {
  const initialProvider = connection?.provider ?? "custom";
  const initialTemplate = getProviderTemplate(initialProvider);
  const [provider, setProvider] = useState(initialProvider);
  const [endpoint, setEndpoint] = useState(connection?.endpoint ?? "");
  const [region, setRegion] = useState(connection?.region ?? initialTemplate.regionHint);
  const [addressing, setAddressing] = useState(
    connection?.addressing ?? initialTemplate.addressingHint,
  );
  const [endpointEdited, setEndpointEdited] = useState(Boolean(connection));
  const [regionEdited, setRegionEdited] = useState(Boolean(connection));
  const [addressingEdited, setAddressingEdited] = useState(Boolean(connection));
  const [accessKeyId, setAccessKeyId] = useState("");
  const [secretAccessKey, setSecretAccessKey] = useState("");
  const [sessionToken, setSessionToken] = useState("");
  const [sessionExpiresAt, setSessionExpiresAt] = useState("");
  const [skipTlsVerify, setSkipTlsVerify] = useState(Boolean(connection?.skipTlsVerify));
  const [acceptedHttpWarning, setAcceptedHttpWarning] = useState(
    Boolean(connection?.acceptedHttpWarning),
  );
  const replacingCredentials = Boolean(
    accessKeyId || secretAccessKey || sessionToken || sessionExpiresAt,
  );
  const requiresCredentialPair = !connection || replacingCredentials;
  const missingCredentialPair =
    Boolean(connection) && replacingCredentials && !(accessKeyId && secretAccessKey);
  const requiresHttpWarning =
    isHttpEndpoint(endpoint) &&
    Boolean(
      accessKeyId || secretAccessKey || sessionToken || connectionHasStoredSecret(connection),
    );
  return (
    <form className="connection-form" onSubmit={(event) => void onSubmit(event)}>
      <div className="connection-form-header">
        <div>
          <h2>{connection ? "Connection" : "New Connection"}</h2>
          <span>{providerDisplayName(provider)}</span>
        </div>
        {connection && (
          <span className={`connection-form-status ${connection.status}`}>
            <span className={`status-dot ${connection.status}`} />
            {connection.status}
          </span>
        )}
      </div>

      {!connection && (
        <section className="connection-section connection-import-section">
          <h3>
            <Archive />
            Import
          </h3>
          <div className="connection-import-panel">
            {!importAvailable && (
              <>
                <AppButton
                  aria-label="Import connections"
                  className="secondary-button connection-import-scan"
                  disabled
                  type="button"
                >
                  <Archive />
                  Import unavailable
                </AppButton>
                <div className="inline-warning">
                  <ShieldAlert />
                  {importUnavailableMessage}
                </div>
              </>
            )}
            {importAvailable && (
              <AppButton
                aria-label="Import connections"
                className="secondary-button connection-import-scan"
                disabled={importLoading}
                onClick={() => void onLoadImports()}
                type="button"
              >
                {importLoading ? <Loader2 className="spin" /> : <Archive />}
                {importLoading ? "Scanning" : "Import connections"}
              </AppButton>
            )}
            {importError && (
              <div className="inline-warning">
                <ShieldAlert />
                {importError}
              </div>
            )}
            {importCandidates && !importLoading && importCandidates.length === 0 && (
              <p className="import-unavailable">No importable connections found.</p>
            )}
            {importCandidates && importCandidates.length > 0 && (
              <div className="import-list connection-import-list">
                {importCandidates.map((candidate) => (
                  <AppButton
                    aria-label={`Import ${candidate.displayName}`}
                    disabled={importingCandidateId === candidate.id}
                    key={candidate.id}
                    onClick={() => void onImportCandidate(candidate)}
                    type="button"
                  >
                    {candidate.displayName}
                    <small>{candidate.maskedAccessKeyId ?? candidate.source}</small>
                  </AppButton>
                ))}
              </div>
            )}
            {importHttpWarningCandidate && (
              <div className="inline-warning connection-import-warning">
                <ShieldAlert />
                <span>
                  {importHttpWarningCandidate.displayName} uses an unencrypted HTTP endpoint.
                  Imported credentials may be sent without TLS when this connection is used.
                </span>
                <dl className="result-summary">
                  <dt>Endpoint</dt>
                  <dd>{redactedEndpointPreview(importHttpWarningCandidate.endpoint)}</dd>
                </dl>
                <AppButton
                  aria-label="Accept HTTP import warning"
                  disabled={importingCandidateId === importHttpWarningCandidate.id}
                  onClick={() => void onAcceptImportHttpWarning(importHttpWarningCandidate)}
                  type="button"
                >
                  <ShieldAlert />
                  Accept and Import
                </AppButton>
              </div>
            )}
          </div>
        </section>
      )}

      <section className="connection-section">
        <h3>
          <Monitor />
          Endpoint
        </h3>
        <div className="connection-field-grid">
          <label className="connection-field">
            <span>Display name</span>
            <input
              aria-label="Display name"
              name="displayName"
              defaultValue={connection?.displayName}
              placeholder="Production backups"
              required
            />
          </label>
          <label className="connection-field">
            <span>Provider</span>
            <select
              aria-label="Provider"
              name="provider"
              value={provider}
              onChange={(event) => {
                const nextProvider = event.currentTarget.value as typeof provider;
                const template = getProviderTemplate(nextProvider);
                setProvider(nextProvider);
                if (!endpointEdited) {
                  setEndpoint(template.endpointHint);
                }
                if (!regionEdited) {
                  setRegion(template.regionHint);
                }
                if (!addressingEdited) {
                  setAddressing(template.addressingHint);
                }
              }}
            >
              {PROVIDER_TEMPLATES.map((template) => (
                <option key={template.id} value={template.id}>
                  {template.name}
                </option>
              ))}
            </select>
          </label>
          <label className="connection-field span-2">
            <span>Endpoint URL</span>
            <input
              aria-label="Endpoint URL"
              name="endpoint"
              value={endpoint}
              onChange={(event) => {
                setEndpointEdited(true);
                setEndpoint(event.currentTarget.value);
              }}
              placeholder="https://s3.example.com"
              required
            />
          </label>
          <label className="connection-field">
            <span>Region</span>
            <input
              aria-label="Region"
              name="region"
              value={region}
              onChange={(event) => {
                setRegionEdited(true);
                setRegion(event.currentTarget.value);
              }}
              placeholder="us-east-1"
              required
            />
          </label>
          <label className="connection-field">
            <span>Addressing style</span>
            <select
              aria-label="Addressing style"
              name="addressing"
              value={addressing}
              onChange={(event) => {
                setAddressingEdited(true);
                setAddressing(event.currentTarget.value as typeof addressing);
              }}
            >
              <option value="path">Path-style</option>
              <option value="virtual">Virtual-hosted</option>
            </select>
          </label>
        </div>
      </section>

      <section className="connection-section">
        <h3>
          <KeyRound />
          Credentials
        </h3>
        <div className="connection-field-grid">
          <label className="connection-field">
            <span>Access key ID</span>
            <input
              aria-label="Access key ID"
              name="accessKeyId"
              value={accessKeyId}
              onChange={(event) => setAccessKeyId(event.currentTarget.value)}
              placeholder="Access key ID"
              required={requiresCredentialPair}
            />
          </label>
          <label className="connection-field">
            <span>Secret access key</span>
            <input
              aria-label="Secret access key"
              name="secretAccessKey"
              type="password"
              value={secretAccessKey}
              onChange={(event) => setSecretAccessKey(event.currentTarget.value)}
              placeholder="Secret access key"
              required={requiresCredentialPair}
            />
          </label>
        </div>
        {missingCredentialPair && (
          <div className="inline-warning">
            <ShieldAlert />
            Enter both access key ID and secret access key to replace stored credentials.
          </div>
        )}
        <div className="connection-field-grid compact">
          <label className="connection-field">
            <span>Session token</span>
            <input
              aria-label="Session token"
              name="sessionToken"
              type="password"
              value={sessionToken}
              onChange={(event) => setSessionToken(event.currentTarget.value)}
              placeholder="Session token"
            />
          </label>
          <label className="connection-field">
            <span>Session expires at</span>
            <input
              aria-label="Session expires at"
              name="sessionExpiresAt"
              value={sessionExpiresAt}
              onChange={(event) => setSessionExpiresAt(event.currentTarget.value)}
              placeholder="ISO 8601 timestamp"
            />
          </label>
        </div>
      </section>

      <section className="connection-section">
        <h3>
          <ShieldAlert />
          Security
        </h3>
        <div className="connection-field-grid">
          <label className="connection-field span-2">
            <span>Custom CA bundle path</span>
            <input
              aria-label="Custom CA bundle path"
              name="customCaBundlePath"
              defaultValue={connection?.customCaBundlePath}
              placeholder="/etc/ssl/object-store-ca.pem"
            />
          </label>
        </div>
        <div className="connection-checks span-2">
          <label>
            <input
              aria-label="Skip TLS verification"
              name="skipTlsVerify"
              type="checkbox"
              checked={skipTlsVerify}
              onChange={(event) => setSkipTlsVerify(event.currentTarget.checked)}
            />
            <span>Skip TLS verification</span>
          </label>
          <label>
            <input
              aria-label="Accept HTTP credential warning"
              name="acceptedHttpWarning"
              type="checkbox"
              checked={acceptedHttpWarning}
              required={requiresHttpWarning}
              onChange={(event) => setAcceptedHttpWarning(event.currentTarget.checked)}
            />
            <span>Accept HTTP credential warning</span>
          </label>
        </div>
        {skipTlsVerify && (
          <div className="inline-warning">
            <ShieldAlert />
            TLS certificate verification is disabled. Prefer a custom CA bundle whenever possible.
          </div>
        )}
        {requiresHttpWarning && !acceptedHttpWarning && (
          <div className="inline-warning">
            <ShieldAlert />
            Credentials will be sent over unencrypted HTTP.
          </div>
        )}
      </section>

      <section className="connection-section">
        <h3>
          <Folder />
          Buckets
        </h3>
        <div className="connection-field-grid">
          <label className="connection-field span-2">
            <span>Pinned buckets</span>
            <textarea
              aria-label="Pinned buckets"
              name="pinnedBuckets"
              defaultValue={connection?.pinnedBuckets.join("\n")}
              placeholder="one-bucket-per-line"
            />
          </label>
        </div>
      </section>

      {connection && validation && (
        <div className={validation.ok ? "validation-result success" : "validation-result error"}>
          <span className={`status-dot ${validation.ok ? "verified" : "error"}`} />
          <strong>{validation.ok ? "Verified" : "Error"}</strong>
          <span>{validation.message}</span>
          <small>{validation.checkedAt}</small>
        </div>
      )}
      <div className="dialog-actions connection-actions">
        {connection && (
          <AppButton
            aria-label="Test connection"
            disabled={testing}
            icon={testing ? <Loader2 className="spin" /> : <RefreshCw />}
            onClick={() => void onTest()}
            type="button"
          >
            {testing ? "Testing" : "Test"}
          </AppButton>
        )}
        {connection && (
          <AppButton
            aria-label="Remove connection"
            icon={<Trash2 />}
            onClick={() => onRemove(connection)}
            type="button"
            variant="danger"
          >
            Remove
          </AppButton>
        )}
        <AppButton aria-label="Save connection" icon={<Check />} type="submit" variant="primary">
          Save
        </AppButton>
      </div>
    </form>
  );
}

function TextAreaDialog({
  description,
  title,
  value,
  warnings = [],
  onChange,
  onConfirm,
}: {
  description?: string;
  title: string;
  value: string;
  warnings?: string[];
  onChange(value: string): void;
  onConfirm(): Promise<void>;
}): ReactElement {
  const blocked = warnings.length > 0;
  return (
    <div className="dialog-stack">
      <h2>{title}</h2>
      {description && <p>{description}</p>}
      <textarea
        aria-label={title}
        value={value}
        onChange={(event) => onChange(event.currentTarget.value)}
      />
      {warnings.map((warning) => (
        <p className="danger" key={warning}>
          {warning}
        </p>
      ))}
      <AppButton aria-label={`Save ${title}`} disabled={blocked} onClick={() => void onConfirm()}>
        <Check />
        Save
      </AppButton>
    </div>
  );
}

function mergeRows(existing: ObjectRow[], incoming: ObjectRow[]): ObjectRow[] {
  const byId = new Map(existing.map((row) => [row.id, row]));
  for (const row of incoming) {
    byId.set(row.id, row);
  }
  return [...byId.values()];
}

function optimisticUploadRows(paths: string[], prefix: string): ObjectRow[] {
  const rowPrefix = normalizedRemoteUploadPrefix(prefix);
  const byKey = new Map<string, ObjectRow>();
  for (const path of paths) {
    const key = remoteUploadKeyForLocalPath(prefix, path);
    if (!key) {
      continue;
    }
    byKey.set(key, makeObjectRow({ key, prefix: rowPrefix, type: "object" }));
  }
  return [...byKey.values()];
}

function remoteUploadKeyForLocalPath(prefix: string, path: string): string | undefined {
  const basename = localUploadPathBasename(path);
  if (!basename) {
    return undefined;
  }
  return `${normalizedRemoteUploadPrefix(prefix)}${basename}`;
}

function normalizedRemoteUploadPrefix(prefix: string): string {
  if (!prefix) {
    return "";
  }
  return prefix.endsWith("/") ? prefix : `${prefix}/`;
}

function localUploadPathBasename(path: string): string | undefined {
  const normalized = path.replace(/[\\/]+$/u, "");
  if (!normalized) {
    return undefined;
  }
  return normalized.split(/[\\/]/u).pop() || undefined;
}

function parseKeyValueLines(
  input: string,
  options: { normalizeKey?(key: string): string } = {},
): Record<string, string> {
  return Object.fromEntries(
    input
      .split(/\r?\n/u)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const delimiter = line.indexOf("=");
        const key = delimiter === -1 ? line : line.slice(0, delimiter).trim();
        const value = delimiter === -1 ? "" : line.slice(delimiter + 1).trim();
        return [options.normalizeKey ? options.normalizeKey(key) : key, value];
      }),
  );
}

function tagDialogWarnings(input: string): string[] {
  return uniqueStrings([
    ...validateObjectTags(parseKeyValueLines(input)),
    ...(hasDuplicateKeyValueKeys(input, { caseInsensitive: true })
      ? [DUPLICATE_TAG_KEYS_WARNING]
      : []),
  ]);
}

function hasDuplicateKeyValueKeys(
  input: string,
  options: { caseInsensitive?: boolean; normalizeKey?(key: string): string } = {},
): boolean {
  const seen = new Set<string>();
  for (const key of keyValueLineKeys(input)) {
    if (!key) {
      continue;
    }
    const normalizedKey = options.normalizeKey ? options.normalizeKey(key) : key;
    const normalized = options.caseInsensitive ? normalizedKey.toLowerCase() : normalizedKey;
    if (seen.has(normalized)) {
      return true;
    }
    seen.add(normalized);
  }
  return false;
}

function keyValueLineKeys(input: string): string[] {
  return input
    .split(/\r?\n/u)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const delimiter = line.indexOf("=");
      return delimiter === -1 ? line : line.slice(0, delimiter).trim();
    });
}

function metadataValuesFromDetails(details: HeadObjectDetails): MetadataDialogValues {
  return {
    contentType: normalizeOptionalMetadataValue(details.contentType),
    contentDisposition: normalizeOptionalMetadataValue(details.contentDisposition),
    contentEncoding: normalizeOptionalMetadataValue(details.contentEncoding),
    cacheControl: normalizeOptionalMetadataValue(details.cacheControl),
    userMetadata: normalizeUserMetadataRecord(details.metadata),
  };
}

function metadataValuesFromDialog(dialog: MetadataDialogState): MetadataDialogValues {
  return {
    contentType: normalizeOptionalMetadataValue(dialog.contentType),
    contentDisposition: normalizeOptionalMetadataValue(dialog.contentDisposition),
    contentEncoding: normalizeOptionalMetadataValue(dialog.contentEncoding),
    cacheControl: normalizeOptionalMetadataValue(dialog.cacheControl),
    userMetadata: parseKeyValueLines(dialog.userMetadata, {
      normalizeKey: normalizeUserMetadataKey,
    }),
  };
}

function metadataDialogWarnings(dialog: MetadataDialogState): string[] {
  const metadata = metadataValuesFromDialog(dialog);
  const validationWarnings = validateMetadataRewrite({
    connectionId: "" as ConnectionId,
    bucket: "",
    key: "",
    contentType: metadata.contentType,
    contentDisposition: metadata.contentDisposition,
    contentEncoding: metadata.contentEncoding,
    cacheControl: metadata.cacheControl,
    userMetadata: metadata.userMetadata,
  }).filter((warning) => warning !== NO_METADATA_CHANGES_WARNING);
  return uniqueStrings(
    [
      ...validationWarnings,
      metadataDialogHasDuplicateUserMetadata(dialog)
        ? DUPLICATE_USER_METADATA_KEYS_WARNING
        : undefined,
      metadataRewriteRestoreWarning(dialog.storageClass),
      metadataDialogHasChanges(dialog) ? undefined : NO_METADATA_CHANGES_WARNING,
    ].filter((warning): warning is string => Boolean(warning)),
  );
}

function metadataDialogHasChanges(dialog: MetadataDialogState): boolean {
  const current = metadataValuesFromDialog(dialog);
  const original = dialog.original;
  return (
    current.contentType !== original.contentType ||
    current.contentDisposition !== original.contentDisposition ||
    current.contentEncoding !== original.contentEncoding ||
    current.cacheControl !== original.cacheControl ||
    !stringRecordsEqual(current.userMetadata, original.userMetadata)
  );
}

function metadataDialogHasInvalidUserMetadata(dialog: MetadataDialogState): boolean {
  return Object.keys(metadataValuesFromDialog(dialog).userMetadata).some(
    (key) => key.trim() === "",
  );
}

function metadataDialogHasDuplicateUserMetadata(dialog: MetadataDialogState): boolean {
  return hasDuplicateKeyValueKeys(dialog.userMetadata, {
    caseInsensitive: true,
    normalizeKey: normalizeUserMetadataKey,
  });
}

function normalizeOptionalMetadataValue(value: string | undefined): string | undefined {
  const trimmed = value?.trim() ?? "";
  return trimmed ? trimmed : undefined;
}

function stringRecordsEqual(left: Record<string, string>, right: Record<string, string>): boolean {
  const leftEntries = Object.entries(left).sort(([leftKey], [rightKey]) =>
    leftKey.localeCompare(rightKey),
  );
  const rightEntries = Object.entries(right).sort(([leftKey], [rightKey]) =>
    leftKey.localeCompare(rightKey),
  );
  return (
    leftEntries.length === rightEntries.length &&
    leftEntries.every(
      ([key, value], index) =>
        key === rightEntries[index]?.[0] && value === rightEntries[index]?.[1],
    )
  );
}

function formatKeyValueLines(input: Record<string, string>): string {
  return Object.entries(input)
    .map(([key, value]) => `${key}=${value}`)
    .join("\n");
}

function formatMetadata(input: Record<string, string>): string {
  const entries = Object.entries(input);
  return entries.length === 0 ? "" : entries.map(([key, value]) => `${key}=${value}`).join(", ");
}

function redactedEndpointPreview(endpoint: string | undefined): string {
  const trimmed = endpoint?.trim() ?? "";
  if (!trimmed) {
    return "";
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.username) {
      parsed.username = "[REDACTED]";
    }
    if (parsed.password) {
      parsed.password = "[REDACTED]";
    }
    for (const key of parsed.searchParams.keys()) {
      if (isSensitiveEndpointParam(key)) {
        parsed.searchParams.set(key, "[REDACTED]");
      }
    }
    return parsed.toString().replaceAll("%5BREDACTED%5D", "[REDACTED]");
  } catch {
    return redactedEndpointFallback(trimmed);
  }
}

function redactedEndpointFallback(endpoint: string): string {
  return endpoint
    .replace(/\/\/[^/@\s]+@/gu, "//[REDACTED]@")
    .replace(
      /((?:^|[?&#\s])[^=&\s]*(?:signature|credential|token|authorization|access.?key|secret|password)[^=&\s]*=)[^&\s]+/giu,
      "$1[REDACTED]",
    );
}

function isSensitiveEndpointParam(key: string): boolean {
  return /signature|credential|token|authorization|access.?key|secret|password/iu.test(key);
}

function isHttpEndpoint(endpoint: string | undefined): boolean {
  return endpoint?.trim().toLowerCase().startsWith("http://") ?? false;
}

function connectionHasStoredSecret(connection: ConnectionMetadata | undefined): boolean {
  return Boolean(
    connection && (connection.maskedAccessKeyId.trim() || connection.secretStorage === "plaintext"),
  );
}

function formatChecksums(input?: Record<string, string>): string {
  if (!input) {
    return "";
  }
  return Object.entries(input)
    .filter(([, value]) => Boolean(value))
    .map(([key, value]) => `${key.toUpperCase()}=${value}`)
    .join(", ");
}

function isMultipartEtag(etag?: string): boolean {
  return Boolean(etag && /-[1-9]\d*"?$/u.test(etag));
}

function stringOrUndefined(value: FormDataEntryValue | null): string | undefined {
  const stringValue = typeof value === "string" ? value.trim() : "";
  return stringValue ? stringValue : undefined;
}

function normalizeManualBucketName(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) {
    return "";
  }
  if (startsWithS3UriScheme(trimmed)) {
    return normalizeManualBucketSegment(trimmed.slice("s3://".length).split("/")[0] ?? "");
  }
  return normalizeManualBucketSegment(trimmed.split("/")[0] ?? "");
}

function directJumpBucketForPath(currentBucket: string, path: string): string {
  const trimmed = path.trim();
  if (!startsWithS3UriScheme(trimmed)) {
    return currentBucket;
  }
  return normalizeManualBucketSegment(trimmed.slice("s3://".length).split("/")[0] ?? "");
}

function shouldOfferRegionAdoption(
  connection: ConnectionMetadata | undefined,
  bucket: string,
  correctRegion: string,
): boolean {
  const reportedRegion = correctRegion.trim().toLowerCase();
  if (!connection || !bucket || !reportedRegion) {
    return false;
  }
  if (connection.provider === "cloudflare-r2" || connection.provider === "minio") {
    return false;
  }
  const effectiveRegion = (connection.bucketRegions[bucket] ?? connection.region)
    .trim()
    .toLowerCase();
  return effectiveRegion !== reportedRegion;
}

function startsWithS3UriScheme(value: string): boolean {
  return value.slice(0, "s3://".length).toLowerCase() === "s3://";
}

function normalizeManualBucketSegment(segment: string): string {
  const trimmed = segment.trim();
  if (!trimmed) {
    return "";
  }
  try {
    const decoded = decodeURIComponent(trimmed).trim();
    return decoded.includes("/") ? "" : decoded;
  } catch {
    return trimmed;
  }
}

function suggestedDownloadFilePath(
  currentDestination: string,
  key: string,
  destinationKind: NonNullable<DownloadRequest["destinationKind"]>,
): string {
  if (destinationKind === "file" && currentDestination.trim()) {
    return currentDestination.trim();
  }
  const filename = key.split("/").filter(Boolean).at(-1) ?? "download";
  const directory = currentDestination.trim().replace(/\/+$/u, "");
  return directory ? `${directory}/${filename}` : filename;
}

function localDownloadPath(destination: string, key: string): string {
  const trimmed = destination.trim();
  const root = trimmed === "/" ? "/" : trimmed.replace(/\/+$/u, "");
  const relative = localRelativePathForKey(key).join("/");
  if (root === "/") {
    return `/${relative}`;
  }
  return root ? `${root}/${relative}` : relative;
}

function dialogSourceFromTab(tab?: BrowseTabState): DialogSource | undefined {
  if (!tab?.connectionId || !tab.bucket) {
    return undefined;
  }
  return {
    tabId: tab.id,
    connectionId: tab.connectionId,
    bucket: tab.bucket,
    prefix: tab.prefix,
  };
}

function isActiveDialogSource(tab: BrowseTabState | undefined, source: DialogSource): boolean {
  return (
    tab?.id === source.tabId &&
    tab.connectionId === source.connectionId &&
    tab.bucket === source.bucket &&
    tab.prefix === source.prefix
  );
}

function isSameDialogSource(left: DialogSource, right: DialogSource): boolean {
  return (
    left.tabId === right.tabId &&
    left.connectionId === right.connectionId &&
    left.bucket === right.bucket &&
    left.prefix === right.prefix
  );
}

function isSameDownloadDialog(dialog: DialogState, expected: DownloadDialogState): boolean {
  return (
    dialog.kind === "download" &&
    isSameDialogSource(dialog.source, expected.source) &&
    areStringArraysEqual(dialog.keys, expected.keys) &&
    areStringArraysEqual(dialog.prefixes, expected.prefixes) &&
    dialog.destination === expected.destination &&
    dialog.destinationKind === expected.destinationKind &&
    dialog.conflictPolicy === expected.conflictPolicy &&
    dialog.rememberDefault === expected.rememberDefault &&
    dialog.alwaysAsk === expected.alwaysAsk
  );
}

function isSameUploadDialog(dialog: DialogState, expected: UploadDialogState): boolean {
  return (
    dialog.kind === "upload" &&
    isSameDialogSource(dialog.source, expected.source) &&
    areStringArraysEqual(dialog.paths, expected.paths) &&
    dialog.prefix === expected.prefix &&
    dialog.conflictPolicy === expected.conflictPolicy
  );
}

function isSameRegionMismatchDialog(
  dialog: DialogState,
  expected: RegionMismatchDialogState,
): boolean {
  return (
    dialog.kind === "region-mismatch" &&
    dialog.connectionId === expected.connectionId &&
    dialog.bucket === expected.bucket &&
    dialog.currentRegion === expected.currentRegion &&
    dialog.correctRegion === expected.correctRegion &&
    dialog.retryPath === expected.retryPath &&
    areBrowseTabsSameLocation(dialog.retryTab, expected.retryTab)
  );
}

function isSameDeleteDialog(
  dialog: DialogState,
  source: DialogSource,
  keys: string[],
  prefixes: string[],
): boolean {
  return (
    dialog.kind === "confirm-delete" &&
    isSameDialogSource(dialog.source, source) &&
    areStringArraysEqual(dialog.keys, keys) &&
    areStringArraysEqual(dialog.prefixes, prefixes)
  );
}

function isSameDeleteBucketDialog(
  dialog: DialogState,
  bucket: BucketSummary,
  source: ConnectionDialogSource,
): boolean {
  return (
    dialog.kind === "confirm-delete-bucket" &&
    dialog.bucket.name === bucket.name &&
    dialog.source.tabId === source.tabId &&
    dialog.source.connectionId === source.connectionId
  );
}

function isSameRenameDialog(
  dialog: DialogState,
  source: DialogSource,
  rows: ObjectRow[],
  destinationBucket: string,
  destinationPrefix: string,
  operation: RemoteCopyMode,
  remoteConflictPolicy: RemoteConflictPolicy,
  singleObjectName?: string,
): boolean {
  return (
    dialog.kind === "rename" &&
    isSameDialogSource(dialog.source, source) &&
    areObjectRowsEqual(dialog.rows, rows) &&
    dialog.destinationBucket === destinationBucket &&
    dialog.destinationPrefix === destinationPrefix &&
    dialog.operation === operation &&
    dialog.remoteConflictPolicy === remoteConflictPolicy &&
    dialog.singleObjectName === singleObjectName
  );
}

function isSameTagsDialog(
  dialog: DialogState,
  source: DialogSource,
  key: string,
  tags: string,
): boolean {
  return (
    dialog.kind === "tags" &&
    isSameDialogSource(dialog.source, source) &&
    dialog.key === key &&
    dialog.tags === tags
  );
}

function isSameMetadataDialog(dialog: DialogState, expected: MetadataDialogState): boolean {
  return (
    dialog.kind === "metadata" &&
    isSameDialogSource(dialog.source, expected.source) &&
    dialog.key === expected.key &&
    dialog.contentType === expected.contentType &&
    dialog.contentDisposition === expected.contentDisposition &&
    dialog.contentEncoding === expected.contentEncoding &&
    dialog.cacheControl === expected.cacheControl &&
    dialog.userMetadata === expected.userMetadata &&
    dialog.storageClass === expected.storageClass &&
    areMetadataDialogValuesEqual(dialog.original, expected.original)
  );
}

function areMetadataDialogValuesEqual(
  left: MetadataDialogValues,
  right: MetadataDialogValues,
): boolean {
  return (
    left.contentType === right.contentType &&
    left.contentDisposition === right.contentDisposition &&
    left.contentEncoding === right.contentEncoding &&
    left.cacheControl === right.cacheControl &&
    areStringRecordsEqual(left.userMetadata, right.userMetadata)
  );
}

function areStringArraysEqual(left: string[], right: string[]): boolean {
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

function areStringRecordsEqual(
  left: Record<string, string>,
  right: Record<string, string>,
): boolean {
  const leftEntries = Object.entries(left);
  return (
    leftEntries.length === Object.keys(right).length &&
    leftEntries.every(([key, value]) => right[key] === value)
  );
}

function areBrowseTabsSameLocation(left?: BrowseTabState, right?: BrowseTabState): boolean {
  return (
    left?.id === right?.id &&
    left?.connectionId === right?.connectionId &&
    left?.bucket === right?.bucket &&
    left?.prefix === right?.prefix
  );
}

function areObjectRowsEqual(left: ObjectRow[], right: ObjectRow[]): boolean {
  return (
    left.length === right.length &&
    left.every((row, index) => {
      const other = right[index];
      if (!other) {
        return false;
      }
      return row.id === other.id && row.type === other.type && row.key === other.key;
    })
  );
}

function isActiveDialogSourceInState(state: AppState, source: DialogSource): boolean {
  return isActiveDialogSource(
    state.tabs.find((tab) => tab.id === state.activeTabId),
    source,
  );
}

function connectionDialogSourceFromTab(tab?: BrowseTabState): ConnectionDialogSource | undefined {
  if (!tab?.connectionId) {
    return undefined;
  }
  return {
    tabId: tab.id,
    connectionId: tab.connectionId,
  };
}

function isActiveConnectionDialogSource(
  tab: BrowseTabState | undefined,
  source: ConnectionDialogSource,
): boolean {
  return tab?.id === source.tabId && tab.connectionId === source.connectionId;
}

function isActiveCopyContextSource(
  tab: BrowseTabState | undefined,
  source: CopyContextSource,
): boolean {
  return "bucket" in source
    ? isActiveDialogSource(tab, source)
    : isActiveConnectionDialogSource(tab, source);
}

function isActiveConnectionDialogSourceInState(
  state: AppState,
  source: ConnectionDialogSource,
): boolean {
  return isActiveConnectionDialogSource(
    state.tabs.find((tab) => tab.id === state.activeTabId),
    source,
  );
}

function connectionSelectionSourceFromTab(
  tab?: BrowseTabState,
): ConnectionSelectionSource | undefined {
  if (!tab) {
    return undefined;
  }
  return {
    tabId: tab.id,
    connectionId: tab.connectionId,
    bucket: tab.bucket,
    prefix: tab.prefix,
  };
}

function isActiveConnectionSelectionSource(
  tab: BrowseTabState | undefined,
  source: ConnectionSelectionSource,
): boolean {
  return (
    tab?.id === source.tabId &&
    tab.connectionId === source.connectionId &&
    tab.bucket === source.bucket &&
    tab.prefix === source.prefix
  );
}

function isConnectionSelectionTargetInState(
  state: AppState,
  source: ConnectionSelectionSource,
  connectionId: ConnectionId,
): boolean {
  const tab = state.tabs.find((item) => item.id === state.activeTabId);
  return (
    tab?.id === source.tabId &&
    tab.connectionId === connectionId &&
    tab.bucket === undefined &&
    tab.prefix === ""
  );
}

function isTabActivationTargetInState(state: AppState, target: BrowseTabState): boolean {
  const tab = state.tabs.find((item) => item.id === state.activeTabId);
  return (
    tab?.id === target.id &&
    tab.connectionId === target.connectionId &&
    tab.bucket === target.bucket &&
    tab.prefix === target.prefix
  );
}

function bucketSelectionSourceFromTab(tab?: BrowseTabState): BucketSelectionSource | undefined {
  if (!tab?.connectionId) {
    return undefined;
  }
  return {
    tabId: tab.id,
    connectionId: tab.connectionId,
    bucket: tab.bucket,
    prefix: tab.prefix,
  };
}

function isActiveBucketSelectionSource(
  tab: BrowseTabState | undefined,
  source: BucketSelectionSource,
): boolean {
  return (
    tab?.id === source.tabId &&
    tab.connectionId === source.connectionId &&
    tab.bucket === source.bucket &&
    tab.prefix === source.prefix
  );
}

function uniqueStrings(values: string[]): string[] {
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))];
}

function upsertVisibleBucket(
  buckets: BucketSummary[],
  name: string,
  status: BucketSummary["status"] = "unverified",
): BucketSummary[] {
  if (buckets.some((bucket) => bucket.name === name)) {
    return buckets;
  }
  return [...buckets, { name, status, manuallyPinned: true }];
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName.toLowerCase();
  return target.isContentEditable || tag === "input" || tag === "textarea" || tag === "select";
}

function isPreviewShortcutKey(key: string): boolean {
  return key === " " || key === "Spacebar";
}

function isPreviewableObjectRow(row: ObjectRow | undefined): row is ObjectRow {
  return Boolean(row && row.type !== "prefix");
}

function isRowDeletedByRequest(
  row: ObjectRow,
  keys: ReadonlySet<string>,
  prefixes: readonly string[],
): boolean {
  return (
    prefixes.some((prefix) => row.key.startsWith(prefix)) ||
    (row.type !== "prefix" && keys.has(row.key))
  );
}

function isObjectKeyDeletedByRequest(
  key: string,
  keys: ReadonlySet<string>,
  prefixes: readonly string[],
): boolean {
  return keys.has(key) || prefixes.some((prefix) => key.startsWith(prefix));
}

function normalizedProviderError(error: unknown): NormalizedError | undefined {
  if (!error || typeof error !== "object") {
    return undefined;
  }
  const candidate = error as Partial<NormalizedError>;
  return typeof candidate.category === "string" && typeof candidate.message === "string"
    ? (candidate as NormalizedError)
    : undefined;
}

function objectDetailsErrorMarksBucketError(error: NormalizedError): boolean {
  return [
    "clock-skew",
    "credentials-unavailable",
    "network",
    "region-mismatch",
    "session-expired",
    "signature",
    "throttling",
    "tls",
  ].includes(error.category);
}

function userActionErrorMessage(error: unknown): string {
  const normalizedError = normalizedProviderError(error);
  if (normalizedError?.message.trim()) {
    return normalizedError.message.trim();
  }
  if (error instanceof Error && error.message.trim()) {
    return error.message.trim();
  }
  if (typeof error === "string" && error.trim()) {
    return error.trim();
  }
  return "Action failed.";
}
