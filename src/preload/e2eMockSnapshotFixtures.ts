import type { AppState, DiagnosticEntry, RendererSnapshot } from "../shared/types.js";
import { e2eConnectionId, e2eTabId, e2eTimestamp } from "./e2eMockFixtureConstants.js";

export function makeState(): AppState {
  const state: AppState = {
    schemaVersion: 1,
    activeTabId: e2eTabId,
    tabs: [
      {
        id: e2eTabId,
        connectionId: e2eConnectionId,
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
  if (process.env.BUCKY_E2E_SESSION_RESTORE !== "1") {
    return state;
  }

  const activeTab = state.tabs[0]!;
  return {
    ...state,
    tabs: [
      {
        ...activeTab,
        id: "tab_e2e_archive" as typeof activeTab.id,
        bucket: "db-snapshots",
        prefix: "nightly/",
        filterText: "sql",
      },
      {
        ...activeTab,
        selectedKeys: ["README.md", "missing-from-provider.txt"],
        selectedRowIds: ["object:README.md", "object:missing-from-provider.txt"],
      },
    ],
  };
}

export function makeFirstRunState(): AppState {
  const state = makeState();
  return {
    ...state,
    tabs: state.tabs.map(({ bucket: _bucket, connectionId: _connectionId, ...tab }) => tab),
  };
}

export function makeSnapshot(state: AppState): RendererSnapshot {
  const warningStackFixture = process.env.BUCKY_E2E_WARNING_STACK === "1";
  return {
    config: {
      schemaVersion: 1,
      rowSoftCeiling: 250_000,
      alwaysAskDownloadDirectory: false,
      verboseLogging: false,
      connections: [
        {
          id: e2eConnectionId,
          displayName: "AWS",
          provider: "aws-s3",
          endpoint: warningStackFixture ? "http://127.0.0.1:9000" : "https://s3.amazonaws.com",
          region: "us-east-1",
          addressing: "virtual",
          maskedAccessKeyId: "AKIA...E2E",
          skipTlsVerify: warningStackFixture,
          acceptedHttpWarning: !warningStackFixture,
          acceptedTlsWarning: false,
          pinnedBuckets: ["example-backups"],
          bucketRegions: {},
          status: "verified",
          secretStorage: "safe-storage",
          createdAt: e2eTimestamp,
          updatedAt: e2eTimestamp,
        },
      ],
    },
    state,
    capabilities: {
      keyringAvailable: process.env.BUCKY_E2E_KEYRING_UNAVAILABLE !== "1",
      importAwsReadable: true,
      importRcloneReadable: process.env.BUCKY_E2E_IMPORT_PROFILES === "1",
      desktopIntegration: "electron-shell",
      warnings: warningStackFixture
        ? [
            "The desktop integration provider is unavailable, so file and folder actions will continue through the Electron shell fallback until the system portal responds again. Open operations remain available, but desktop-native dialogs may behave differently.",
          ]
        : [],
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
      connectionId: e2eConnectionId,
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
