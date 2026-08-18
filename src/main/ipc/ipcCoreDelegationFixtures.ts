/* oxlint-disable vitest/require-mock-type-parameters */
import { vi } from "vitest";
import type {
  AppState,
  ConnectionId,
  ConnectionMetadata,
  SecretPayload,
  TabId,
  TransferId,
} from "../../shared/types.js";
import type { CoreDelegationFixtures } from "./ipcCoreDelegationFixtureTypes.js";
import { electronMock, importersMock } from "./ipcTestHarness.js";

export function createCoreDelegationFixtures(): CoreDelegationFixtures {
  const connectionId = "conn" as ConnectionId;
  const tabId = "tab" as TabId;
  const transferId = "transfer" as TransferId;
  const connection: ConnectionMetadata = {
    id: connectionId,
    displayName: "Primary",
    provider: "custom",
    endpoint: "https://s3.example.test",
    region: "us-east-1",
    addressing: "path",
    maskedAccessKeyId: "AKIA...TEST",
    skipTlsVerify: false,
    acceptedHttpWarning: true,
    acceptedTlsWarning: false,
    pinnedBuckets: [],
    bucketRegions: {},
    status: "verified",
    secretStorage: "plaintext",
    createdAt: "2026-06-06T00:00:00.000Z",
    updatedAt: "2026-06-06T00:00:00.000Z",
  };
  const state: AppState = {
    schemaVersion: 1,
    activeTabId: tabId,
    tabs: [
      {
        id: tabId,
        connectionId,
        bucket: "bucket",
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
  const configStore = {
    snapshot: {
      schemaVersion: 1,
      connections: [connection],
      rowSoftCeiling: 250_000,
      alwaysAskDownloadDirectory: false,
      verboseLogging: false,
    },
    upsertConnection: vi.fn(async () => connection),
    findConnection: vi.fn(() => connection),
    removeConnection: vi.fn(async () => undefined),
    setDefaultDownloadDirectory: vi.fn(async () => undefined),
    setRowSoftCeiling: vi.fn(async () => undefined),
    setVerboseLogging: vi.fn(async (value: unknown) => Boolean(value)),
  };
  const stateStore = {
    snapshot: state,
    updateTab: vi.fn(async () => state),
    closeTab: vi.fn(async () => state),
    setLayout: vi.fn(async () => state),
  };
  const secretStore = {
    saveSecret: vi.fn(async () => undefined),
    deleteSecret: vi.fn(async () => undefined),
  };
  const s3 = {
    invalidateClientCache: vi.fn(),
    testConnection: vi.fn(async () => ({
      ok: true,
      checkedAt: "2026-06-06T00:00:00.000Z",
      message: "Connected.",
    })),
    listBuckets: vi.fn(async () => []),
    deleteBucket: vi.fn(async () => undefined),
    rememberBucketRegion: vi.fn(async () => undefined),
    bucketVersioning: vi.fn(async () => "Enabled"),
    listPrefix: vi.fn(async () => ({ rows: [] })),
    createObject: vi.fn(async () => ({
      id: "object:notes.txt",
      type: "object",
      key: "notes.txt",
      displayName: "notes.txt",
      size: 0,
    })),
    directJump: vi.fn(async () => ({ treatedAs: "prefix", rows: { rows: [] } })),
    headObject: vi.fn(async () => ({ key: "manifest.json" })),
    preview: vi.fn(async () => ({ kind: "text", text: "ok" })),
    presign: vi.fn(async () => ({
      url: "https://signed.example.test",
      expiresInSeconds: 900,
      warnings: [],
    })),
  };
  const queue = {
    transfers: [],
    startDownload: vi.fn(async () => ({ id: "op_download" })),
    startUpload: vi.fn(async () => ({ id: "op_upload" })),
    startDelete: vi.fn(async () => ({ id: "op_delete" })),
    startRename: vi.fn(async () => ({ id: "op_rename" })),
    startTagEdit: vi.fn(async () => ({ id: "op_tag" })),
    startMetadataRewrite: vi.fn(async () => ({ id: "op_metadata" })),
    cancelTransfer: vi.fn(),
    retryTransfer: vi.fn(async () => ({ id: "op_retry" })),
    cancelOperation: vi.fn(),
    retryOperation: vi.fn(async () => ({ id: "op_retry_operation" })),
  };
  const logger = {
    diagnostics: [],
    setVerbose: vi.fn(),
  };
  const inputSecret: SecretPayload = { accessKeyId: "AKIA", secretAccessKey: "secret" };

  seedCoreDelegationExternalMocks(inputSecret);

  return {
    configStore,
    connection,
    connectionId,
    inputSecret,
    logger,
    queue,
    s3,
    secretStore,
    state,
    stateStore,
    tabId,
    transferId,
  };
}

function seedCoreDelegationExternalMocks(inputSecret: SecretPayload): void {
  importersMock.discoverImportCandidates.mockResolvedValueOnce({
    candidates: [{ id: "import-1", source: "aws", profileName: "default", displayName: "AWS" }],
  });
  importersMock.loadImportMaterial.mockResolvedValueOnce({
    candidate: { displayName: "Imported", endpoint: "https://s3.example.test" },
    secret: inputSecret,
  });
  electronMock.dialog.showOpenDialog
    .mockResolvedValueOnce({
      canceled: false,
      filePaths: ["/tmp/downloads"],
    })
    .mockResolvedValueOnce({
      canceled: false,
      filePaths: ["/tmp/downloads-fallback"],
    })
    .mockResolvedValueOnce({
      canceled: false,
      filePaths: ["/tmp/upload-a.txt", "/tmp/upload-folder"],
    });
  electronMock.dialog.showSaveDialog
    .mockResolvedValueOnce({
      canceled: false,
      filePath: "/tmp/downloads/manifest.json",
    })
    .mockResolvedValueOnce({
      canceled: false,
      filePath: "/tmp/downloads-fallback/manifest.json",
    });
}
