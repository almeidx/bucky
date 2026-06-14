import { maskAccessKey } from "../shared/model.js";
import { CUSTOM_PROVIDER_TEMPLATE, PROVIDER_TEMPLATES } from "../shared/providers.js";
import type { BuckyApi } from "./api.js";
import type {
  AddressingMode,
  AppState,
  BucketSummary,
  ConnectionId,
  CreateConnectionInput,
  DiagnosticEntry,
  OperationId,
  OperationReport,
  ProviderTemplateId,
  RendererConnectionMetadata,
  RendererSnapshot,
  SecretPayload,
  TabId,
  TransferItem,
  UpdateConnectionInput,
} from "../shared/types.js";

const connectionId = "conn_e2e" as ConnectionId;
const tabId = "tab_e2e" as TabId;
const e2eTimestamp = "2026-06-06T00:00:00.000Z";

export function createE2eMockApi(): BuckyApi {
  let state = makeState();
  let snapshot = makeSnapshot(state);
  let transfers: TransferItem[] = [];
  let reports: OperationReport[] = [];
  let operationSequence = 0;
  let connectionSequence = 1;
  const transferListeners = new Set<(items: TransferItem[]) => void>();
  const reportListeners = new Set<(items: OperationReport[]) => void>();
  const snapshotListeners = new Set<(snapshot: RendererSnapshot) => void>();
  const currentSnapshot = (): RendererSnapshot => ({
    ...snapshot,
    state,
    transfers,
  });
  const emitSnapshot = () => {
    const next = currentSnapshot();
    for (const listener of snapshotListeners) {
      listener(next);
    }
  };
  const emitReports = () => {
    const next = [...reports];
    for (const listener of reportListeners) {
      listener(next);
    }
  };
  const pushReport = (kind: OperationReport["kind"], summary: string): OperationReport => {
    operationSequence += 1;
    const report = makeReport(kind, summary, operationSequence);
    reports = [report, ...reports];
    emitReports();
    return report;
  };

  return {
    snapshot: async () => currentSnapshot(),
    providers: async () => PROVIDER_TEMPLATES,
    capabilities: async () => snapshot.capabilities,
    createConnection: async (input) => {
      connectionSequence += 1;
      snapshot = {
        ...snapshot,
        config: {
          ...snapshot.config,
          connections: [
            ...snapshot.config.connections,
            buildCreatedConnection(input, connectionSequence),
          ],
        },
      };
      emitSnapshot();
      return currentSnapshot();
    },
    updateConnection: async (input) => {
      const index = snapshot.config.connections.findIndex(
        (connection) => connection.id === input.id,
      );
      if (index === -1) {
        throw new Error("Connection not found.");
      }
      snapshot = {
        ...snapshot,
        config: {
          ...snapshot.config,
          connections: snapshot.config.connections.map((connection) =>
            connection.id === input.id ? buildUpdatedConnection(connection, input) : connection,
          ),
        },
      };
      emitSnapshot();
      return currentSnapshot();
    },
    removeConnection: async (id) => {
      snapshot = {
        ...snapshot,
        config: {
          ...snapshot.config,
          connections: snapshot.config.connections.filter((connection) => connection.id !== id),
        },
      };
      emitSnapshot();
      return currentSnapshot();
    },
    importCandidates: async () => [],
    importConnection: async (_candidateId, _acceptedHttpWarning) => currentSnapshot(),
    testConnection: async () => ({
      ok: true,
      checkedAt: "2026-06-06T00:00:00.000Z",
      message: "Connected.",
    }),
    listBuckets: async () => makeBuckets(),
    deleteBucket: async () => undefined,
    rememberBucketRegion: async (rememberedConnectionId, bucket, region) => {
      snapshot = {
        ...snapshot,
        config: {
          ...snapshot.config,
          connections: snapshot.config.connections.map((connection) =>
            connection.id === rememberedConnectionId
              ? {
                  ...connection,
                  bucketRegions: {
                    ...connection.bucketRegions,
                    [bucket]: region,
                  },
                }
              : connection,
          ),
        },
      };
      emitSnapshot();
      return currentSnapshot();
    },
    bucketVersioning: async () => undefined,
    listPrefix: async (input) => ({
      bucket: input.bucket,
      prefix: input.prefix,
      rows: [
        {
          id: "prefix:configs/",
          type: "prefix",
          key: "configs/",
          displayName: "configs",
          size: 61_440,
        },
        {
          id: "prefix:database/",
          type: "prefix",
          key: "database/",
          displayName: "database",
          size: 10_951_162_880,
        },
        {
          id: "prefix:volumes/",
          type: "prefix",
          key: "volumes/",
          displayName: "volumes",
          size: 32_444_071_444,
        },
        {
          id: "object:manifest.json",
          type: "object",
          key: "manifest.json",
          displayName: "manifest.json",
          size: 3481,
          lastModified: "2026-06-05T03:15:00.000Z",
          storageClass: "Standard",
          contentType: "application/json",
        },
        {
          id: "object:README.md",
          type: "object",
          key: "README.md",
          displayName: "README.md",
          size: 1200,
          lastModified: "2026-03-12T10:00:00.000Z",
          storageClass: "Standard",
          contentType: "text/markdown",
        },
      ],
      isTruncated: false,
      loadedCount: 5,
      statusMessage: "End of prefix.",
    }),
    cancelListPrefixRequest: async () => undefined,
    directJump: async () => ({
      bucket: "example-backups",
      prefix: "",
      selectedKey: "manifest.json",
      treatedAs: "object",
    }),
    headObject: async (_headConnectionId, bucket, key) => ({
      bucket,
      key,
      escapedKey: encodeURIComponent(key),
      s3Uri: `s3://${bucket}/${key}`,
      size: 3481,
      lastModified: "2026-06-05T03:15:00.000Z",
      etag: "3fb17d47-1",
      storageClass: "Standard",
      contentType: "application/json",
      contentDisposition: "",
      contentEncoding: "",
      cacheControl: "",
      metadata: {},
      tags: { env: "prod", team: "platform" },
    }),
    preview: async (request) => ({
      kind: "json",
      title: request.key,
      contentType: "application/json",
      bytesFetched: 64,
      text: '{\n  "status": "ok"\n}',
    }),
    cancelPreviewRequest: async () => undefined,
    presign: async () => ({
      url: "https://signed.example.test/manifest.json",
      expiresInSeconds: 900,
      warnings: [],
    }),
    startDownload: async () => pushReport("download", "Download queued."),
    startUpload: async () => pushReport("upload", "Upload queued."),
    startDelete: async () => pushReport("delete", "Delete queued."),
    startRename: async (_connectionId, plan) =>
      pushReport(
        plan.operation === "copy" ? "copy" : "rename",
        `${plan.operation === "copy" ? "Copy" : "Rename"} queued.`,
      ),
    startTagEdit: async () => pushReport("tag-edit", "Tag update queued."),
    startMetadataRewrite: async () => pushReport("metadata-rewrite", "Metadata rewrite queued."),
    cancelTransfer: async () => undefined,
    retryTransfer: async () => pushReport("download", "Retry queued."),
    cancelOperation: async () => undefined,
    retryOperation: async () => pushReport("rename", "Retry queued."),
    setDownloadPreferences: async (directory, alwaysAsk) => {
      snapshot = {
        ...snapshot,
        config: {
          ...snapshot.config,
          defaultDownloadDirectory: directory,
          alwaysAskDownloadDirectory: alwaysAsk,
        },
      };
      emitSnapshot();
      return currentSnapshot();
    },
    setRowSoftCeiling: async (ceiling) => {
      snapshot = {
        ...snapshot,
        config: {
          ...snapshot.config,
          rowSoftCeiling: ceiling,
        },
      };
      emitSnapshot();
      return currentSnapshot();
    },
    setVerboseLogging: async (verbose) => {
      snapshot = {
        ...snapshot,
        config: {
          ...snapshot.config,
          verboseLogging: verbose,
        },
      };
      emitSnapshot();
      return currentSnapshot();
    },
    chooseDirectory: async () => "/tmp/bucky-e2e-downloads",
    chooseSavePath: async () => "/tmp/bucky-e2e-downloads/manifest.json",
    chooseUploadPaths: async () => [
      "/tmp/bucky-e2e-uploads/manifest.json",
      "/tmp/bucky-e2e-uploads/site",
    ],
    droppedFilePaths: async (files, items = []) => {
      const paths = new Set(files.map((file) => file.name));
      items.forEach((item) => {
        if (item.kind === "file") {
          const file = item.getAsFile();
          if (file) {
            paths.add(file.name);
          }
        }
      });
      return Array.from(paths);
    },
    localPathExists: async () => false,
    revealPath: async () => undefined,
    openPath: async () => undefined,
    updateTab: async (tab) => {
      const tabs = state.tabs.some((item) => item.id === tab.id)
        ? state.tabs.map((item) => (item.id === tab.id ? tab : item))
        : [...state.tabs, tab];
      state = {
        ...state,
        activeTabId: tab.id,
        tabs,
      };
      emitSnapshot();
      return state;
    },
    closeTab: async (closedTabId) => {
      const remaining = state.tabs.filter((tab) => tab.id !== closedTabId);
      const tabs = remaining.length > 0 ? remaining : state.tabs;
      state = {
        ...state,
        activeTabId: state.activeTabId === closedTabId ? tabs[0]?.id : state.activeTabId,
        tabs,
      };
      emitSnapshot();
      return state;
    },
    setLayout: async (layout) => {
      state = {
        ...state,
        layout,
      };
      emitSnapshot();
      return state;
    },
    onTransfersChanged: (callback) => {
      transferListeners.add(callback);
      callback([...transfers]);
      return () => {
        transferListeners.delete(callback);
      };
    },
    onReportsChanged: (callback) => {
      reportListeners.add(callback);
      callback([...reports]);
      return () => {
        reportListeners.delete(callback);
      };
    },
    onSnapshotChanged: (callback) => {
      snapshotListeners.add(callback);
      return () => {
        snapshotListeners.delete(callback);
      };
    },
    onNativeMenuCommand: () => () => undefined,
  };
}

function buildCreatedConnection(
  input: CreateConnectionInput,
  sequence: number,
): RendererConnectionMetadata {
  return {
    id: `conn_e2e_${sequence}` as ConnectionId,
    displayName: normalizeString(input.displayName, "Untitled connection"),
    provider: normalizeProvider(input.provider),
    endpoint: normalizeString(input.endpoint, ""),
    region: normalizeString(input.region, "us-east-1"),
    addressing: normalizeAddressing(input.addressing),
    maskedAccessKeyId: maskAccessKey(accessKeyIdFromSecret(input.secret)),
    customCaBundlePath: normalizeOptionalString(input.customCaBundlePath),
    skipTlsVerify: normalizeBoolean(input.skipTlsVerify),
    acceptedHttpWarning: normalizeBoolean(input.acceptedHttpWarning),
    pinnedBuckets: normalizeStringList(input.pinnedBuckets),
    bucketRegions: {},
    status: "unverified",
    secretStorage: "keyring",
    createdAt: e2eTimestamp,
    updatedAt: e2eTimestamp,
  };
}

function buildUpdatedConnection(
  existing: RendererConnectionMetadata,
  input: UpdateConnectionInput,
): RendererConnectionMetadata {
  const updated: RendererConnectionMetadata = {
    ...existing,
    updatedAt: e2eTimestamp,
  };
  if (input.displayName !== undefined) {
    updated.displayName = normalizeString(input.displayName, "Untitled connection");
  }
  if (input.provider !== undefined) {
    updated.provider = normalizeProvider(input.provider);
  }
  if (input.endpoint !== undefined) {
    updated.endpoint = normalizeString(input.endpoint, "");
  }
  if (input.region !== undefined) {
    updated.region = normalizeString(input.region, "us-east-1");
  }
  if (input.addressing !== undefined) {
    updated.addressing = normalizeAddressing(input.addressing);
  }
  if (Object.hasOwn(input, "customCaBundlePath")) {
    updated.customCaBundlePath = normalizeOptionalString(input.customCaBundlePath);
  }
  if (input.skipTlsVerify !== undefined) {
    updated.skipTlsVerify = normalizeBoolean(input.skipTlsVerify);
  }
  if (input.acceptedHttpWarning !== undefined) {
    updated.acceptedHttpWarning = normalizeBoolean(input.acceptedHttpWarning);
  }
  if (input.pinnedBuckets !== undefined) {
    updated.pinnedBuckets = normalizeStringList(input.pinnedBuckets);
  }
  if (input.secret) {
    updated.maskedAccessKeyId = maskAccessKey(accessKeyIdFromSecret(input.secret));
  }
  return updated;
}

function normalizeString(value: unknown, fallback: string): string {
  if (typeof value !== "string") {
    return fallback;
  }
  const trimmed = value.trim();
  return trimmed || fallback;
}

function normalizeOptionalString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value : undefined;
}

function normalizeBoolean(value: unknown): boolean {
  return value === true;
}

function normalizeAddressing(value: unknown): AddressingMode {
  return value === "virtual" ? "virtual" : "path";
}

function normalizeProvider(value: unknown): ProviderTemplateId {
  return typeof value === "string" && PROVIDER_TEMPLATES.some((template) => template.id === value)
    ? (value as ProviderTemplateId)
    : CUSTOM_PROVIDER_TEMPLATE.id;
}

function normalizeStringList(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const seen = new Set<string>();
  const items: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") {
      continue;
    }
    const trimmed = item.trim();
    if (!trimmed || seen.has(trimmed)) {
      continue;
    }
    seen.add(trimmed);
    items.push(trimmed);
  }
  return items;
}

function accessKeyIdFromSecret(secret: SecretPayload | undefined): string {
  return normalizeString(secret?.accessKeyId, "");
}

function makeState(): AppState {
  return {
    schemaVersion: 1,
    activeTabId: tabId,
    tabs: [
      {
        id: tabId,
        connectionId,
        bucket: "example-backups",
        prefix: "",
        filterText: "",
        selectedKeys: [],
        loaded: false,
      },
    ],
    layout: {
      inspectorOpen: true,
      transferDrawerOpen: true,
      diagnosticsOpen: false,
    },
    recentReports: [],
  };
}

function makeSnapshot(state: AppState): RendererSnapshot {
  return {
    config: {
      schemaVersion: 1,
      rowSoftCeiling: 250_000,
      alwaysAskDownloadDirectory: false,
      verboseLogging: false,
      connections: [
        {
          id: connectionId,
          displayName: "AWS",
          provider: "aws-s3",
          endpoint: "https://s3.amazonaws.com",
          region: "us-east-1",
          addressing: "virtual",
          maskedAccessKeyId: "AKIA...E2E",
          skipTlsVerify: false,
          acceptedHttpWarning: true,
          pinnedBuckets: ["example-backups"],
          bucketRegions: {},
          status: "verified",
          secretStorage: "keyring",
          createdAt: e2eTimestamp,
          updatedAt: e2eTimestamp,
        },
      ],
    },
    state,
    capabilities: {
      keyringAvailable: true,
      importAwsReadable: true,
      importRcloneReadable: false,
      desktopIntegration: "electron-shell",
      warnings: [],
    },
    diagnostics: makeDiagnostics(),
    transfers: [],
  };
}

function makeDiagnostics(): DiagnosticEntry[] {
  return [
    {
      id: "diag_e2e_list",
      at: e2eTimestamp,
      connectionId,
      bucket: "example-backups",
      operation: "list-prefix",
      endpoint: "https://s3.amazonaws.com",
      region: "us-east-1",
      httpStatus: 403,
      providerRequestId: "REQ-E2E-LIST",
      retryCount: 1,
      durationMs: 18,
      message: "The provider denied list prefix.",
      raw: '{"Authorization":"[REDACTED]","X-Amz-Signature":"[REDACTED]"}',
    },
  ];
}

function makeBuckets(): BucketSummary[] {
  return [
    { name: "example-backups", status: "verified", manuallyPinned: false },
    { name: "marketplace-assets", status: "verified", manuallyPinned: false },
    { name: "municipal-data", status: "verified", manuallyPinned: false },
    { name: "db-snapshots", status: "verified", manuallyPinned: false },
    { name: "static-cdn", status: "verified", manuallyPinned: false },
    { name: "tf-state", status: "verified", manuallyPinned: false },
  ];
}

function makeReport(
  kind: OperationReport["kind"],
  summary: string,
  sequence: number,
): OperationReport {
  return {
    id: `op_e2e_${kind}_${sequence}` as OperationId,
    kind,
    status: "queued",
    createdAt: e2eTimestamp,
    updatedAt: e2eTimestamp,
    summary,
    itemCount: 1,
    succeeded: 0,
    failed: 0,
    canceled: 0,
    details: [],
  };
}
