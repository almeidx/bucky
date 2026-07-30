import type { AppState, RendererSnapshot } from "../../../../shared/types.js";
import { activeTab, connectionId } from "./appControllerStateModelBaseTestFixtures.js";

export function rendererSnapshot(
  overrides: {
    capabilities?: Partial<RendererSnapshot["capabilities"]>;
    state?: Partial<AppState>;
  } = {},
): RendererSnapshot {
  const tab = activeTab();
  return {
    config: {
      schemaVersion: 1,
      rowSoftCeiling: 1000,
      alwaysAskDownloadDirectory: false,
      verboseLogging: false,
      connections: [
        {
          id: connectionId,
          displayName: "Local Object Store",
          provider: "aws-s3",
          endpoint: "https://s3.example.test",
          region: "us-east-1",
          addressing: "virtual",
          maskedAccessKeyId: "AKIA...TEST",
          skipTlsVerify: false,
          acceptedHttpWarning: false,
          acceptedTlsWarning: false,
          pinnedBuckets: [],
          bucketRegions: { "example-backups": "eu-west-1" },
          status: "verified",
          secretStorage: "keyring",
          createdAt: "2026-06-22T00:00:00.000Z",
          updatedAt: "2026-06-22T00:00:00.000Z",
        },
      ],
    },
    state: {
      schemaVersion: 1,
      activeTabId: tab.id,
      tabs: [tab],
      layout: {
        inspectorOpen: true,
        transferDrawerOpen: true,
        diagnosticsOpen: false,
      },
      recentReports: [],
      ...overrides.state,
    },
    capabilities: {
      keyringAvailable: true,
      importAwsReadable: false,
      importRcloneReadable: false,
      desktopIntegration: "electron-shell",
      warnings: [],
      ...overrides.capabilities,
    },
    diagnostics: [],
    transfers: [],
  };
}
