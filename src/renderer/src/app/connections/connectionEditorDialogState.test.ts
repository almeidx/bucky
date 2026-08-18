import { describe, expect, it } from "vitest";
import type {
  ConnectionId,
  ConnectionMetadata,
  RendererSnapshot,
  ValidationResult,
} from "../../../../shared/types.js";
import {
  connectionEditorDialogState,
  connectionTestedDialogState,
  connectionTestingDialogState,
  refreshedConnectionForValidation,
} from "./connectionEditorState.js";

const connectionId = "connection-1" as ConnectionId;
const validation: ValidationResult = {
  ok: true,
  checkedAt: "2026-06-21T12:00:00.000Z",
  message: "Connected.",
};

describe("connection editor dialog state", () => {
  it("builds connection dialog states for edit and test lifecycles", () => {
    const connection = connectionMetadata({ lastValidation: validation });

    expect(connectionEditorDialogState(connection)).toEqual({
      kind: "connection",
      connection,
      validation,
    });
    expect(connectionTestingDialogState(connection, validation)).toEqual({
      kind: "connection",
      connection,
      validation,
      testing: true,
    });
    expect(connectionTestedDialogState(connection, validation)).toEqual({
      announceValidation: true,
      kind: "connection",
      connection,
      validation,
      testing: false,
    });
  });

  it("looks up refreshed connection metadata after validation snapshots", () => {
    const fallback = connectionMetadata({ displayName: "Fallback" });
    const refreshed = connectionMetadata({ displayName: "Refreshed" });

    expect(refreshedConnectionForValidation(snapshot([refreshed]), fallback)).toBe(refreshed);
    expect(refreshedConnectionForValidation(snapshot([]), fallback)).toBe(fallback);
  });
});

function connectionMetadata(overrides: Partial<ConnectionMetadata> = {}): ConnectionMetadata {
  return {
    id: connectionId,
    displayName: "Local MinIO",
    provider: "minio",
    endpoint: "https://minio.example.test",
    region: "us-east-1",
    addressing: "path",
    maskedAccessKeyId: "MINI...",
    skipTlsVerify: false,
    acceptedHttpWarning: true,
    acceptedTlsWarning: false,
    pinnedBuckets: ["backups"],
    bucketRegions: {},
    status: "verified",
    secretStorage: "keyring",
    createdAt: "2026-06-21T12:00:00.000Z",
    updatedAt: "2026-06-21T12:00:00.000Z",
    ...overrides,
  };
}

function snapshot(connections: ConnectionMetadata[]): RendererSnapshot {
  return {
    config: {
      schemaVersion: 1,
      rowSoftCeiling: 1000,
      defaultDownloadDirectory: undefined,
      alwaysAskDownloadDirectory: true,
      verboseLogging: false,
      connections,
    },
    state: {
      schemaVersion: 1,
      activeTabId: undefined,
      tabs: [],
      layout: {
        diagnosticsOpen: false,
        inspectorOpen: true,
        transferDrawerOpen: false,
      },
      recentReports: [],
    },
    capabilities: {
      keyringAvailable: true,
      importAwsReadable: true,
      importRcloneReadable: true,
      desktopIntegration: "electron-shell",
      warnings: [],
    },
    diagnostics: [],
    transfers: [],
  };
}
