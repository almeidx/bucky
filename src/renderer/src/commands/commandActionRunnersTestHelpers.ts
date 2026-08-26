/* oxlint-disable vitest/require-mock-type-parameters */
import { vi } from "vitest";
import type {
  BrowseTabState,
  ConnectionId,
  ConnectionMetadata,
  ObjectRow,
  TabId,
} from "../../../shared/types.js";
import type { NativeMenuCommandRunnerContext } from "./nativeMenuCommandRunner.js";
import type { PaletteCommandRunnerContext } from "./usePaletteCommandActions.js";

const connectionId = "connection-1" as ConnectionId;

export const activeConnection: ConnectionMetadata = {
  acceptedHttpWarning: false,
  acceptedTlsWarning: false,
  addressing: "virtual",
  bucketRegions: {},
  createdAt: "2026-01-01T00:00:00.000Z",
  displayName: "Example",
  endpoint: "https://s3.example.com",
  id: connectionId,
  maskedAccessKeyId: "AKIA...",
  pinnedBuckets: [],
  provider: "aws-s3",
  region: "us-east-1",
  secretStorage: "keyring",
  skipTlsVerify: false,
  status: "verified",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

export const activeTab: BrowseTabState = {
  bucket: "example-bucket",
  connectionId,
  filterText: "",
  id: "tab-1" as TabId,
  loaded: true,
  prefix: "logs/",
  selectedKeys: [],
};

export const selectedRows: ObjectRow[] = [
  {
    displayName: "manifest.json",
    id: "object:manifest.json",
    key: "manifest.json",
    type: "object",
  },
];

export function nativeContext(
  overrides: Partial<NativeMenuCommandRunnerContext> = {},
): NativeMenuCommandRunnerContext {
  return {
    activeConnection,
    activeTab,
    closeActiveTab: vi.fn(async () => undefined),
    copySelection: vi.fn(async () => undefined),
    diagnosticsOpen: true,
    focusPathInput: vi.fn(),
    importAvailable: true,
    loadImportCandidates: vi.fn(async () => undefined),
    navigateHistory: vi.fn(async () => undefined),
    navigateUp: vi.fn(async () => undefined),
    openCommandPalette: vi.fn(),
    openConnectionEditor: vi.fn(),
    openNewConnectionDialog: vi.fn(),
    openNewTab: vi.fn(async () => undefined),
    openSingleObjectRename: vi.fn(),
    refreshPrefix: vi.fn(async () => undefined),
    requestDelete: vi.fn(async () => undefined),
    requestDownload: vi.fn(async () => undefined),
    requestUpload: vi.fn(async () => undefined),
    selectAllLoaded: vi.fn(async () => undefined),
    selectedRows,
    setDiagnosticsOpen: vi.fn(async () => undefined),
    toggleInspector: vi.fn(async () => undefined),
    toggleTransferDrawer: vi.fn(async () => undefined),
    transientSurfaceOpen: false,
    ...overrides,
  };
}

export function paletteContext(
  overrides: Partial<PaletteCommandRunnerContext> = {},
): PaletteCommandRunnerContext {
  return {
    activeConnection,
    activeTab,
    calculateFolderSize: vi.fn(async () => undefined),
    chooseBucket: vi.fn(async () => undefined),
    closeActiveTab: vi.fn(async () => undefined),
    copySelection: vi.fn(async () => undefined),
    focusPathInput: vi.fn(),
    importAvailable: true,
    jumpPath: vi.fn(async () => undefined),
    loadImportCandidates: vi.fn(async () => undefined),
    openConnectionEditor: vi.fn(),
    openCopySelectionDialog: vi.fn(),
    openManualBucketDialog: vi.fn(),
    openMetadataDialog: vi.fn(async () => undefined),
    openNewConnectionDialog: vi.fn(),
    openNewTab: vi.fn(async () => undefined),
    openPresignDialog: vi.fn(async () => undefined),
    openRenameDialog: vi.fn(),
    openTagsDialog: vi.fn(async () => undefined),
    previewObject: vi.fn(async () => undefined),
    refreshBuckets: vi.fn(async () => undefined),
    refreshPrefix: vi.fn(async () => undefined),
    requestDelete: vi.fn(async () => undefined),
    requestDownload: vi.fn(async () => undefined),
    requestUpload: vi.fn(async () => undefined),
    selectAllLoaded: vi.fn(async () => undefined),
    selectConnection: vi.fn(async () => undefined),
    selectedRows,
    setDiagnosticsOpen: vi.fn(async () => undefined),
    testConnectionFromEditor: vi.fn(async () => undefined),
    toggleInspector: vi.fn(async () => undefined),
    toggleTransferDrawer: vi.fn(async () => undefined),
    ...overrides,
  };
}
