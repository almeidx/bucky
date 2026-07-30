import { describe, expect, it } from "vitest";
import {
  awsCandidate,
  connection,
  httpCandidate,
  objectPage,
  rendererSnapshot,
} from "./connectionImportActionRunnerTestFixtures.js";

describe("connectionImportActionRunnerTestFixtures", () => {
  it("keeps import candidate fixture contracts stable", () => {
    expect(awsCandidate).toEqual({
      id: "aws:prod",
      source: "aws",
      profileName: "default",
      displayName: "AWS prod",
      endpoint: "https://s3.amazonaws.com",
      hasSecret: true,
    });
    expect(httpCandidate).toEqual({
      id: "rclone:local",
      source: "rclone",
      profileName: "default",
      displayName: "Local object store",
      endpoint: "http://127.0.0.1:9000",
      hasSecret: true,
    });
  });

  it("keeps connection, snapshot, and object-page fixture contracts stable", () => {
    const importedConnection = connection({ displayName: "Imported" });
    const connections = [importedConnection];
    const snapshot = rendererSnapshot(connections);

    expect(connection()).toEqual({
      id: "connection-1",
      displayName: "AWS",
      provider: "aws-s3",
      endpoint: "https://s3.amazonaws.com",
      region: "us-east-1",
      addressing: "virtual",
      maskedAccessKeyId: "AKIA...TEST",
      skipTlsVerify: false,
      acceptedHttpWarning: true,
      acceptedTlsWarning: false,
      pinnedBuckets: [],
      bucketRegions: {},
      status: "unverified",
      secretStorage: "keyring",
      createdAt: "2026-06-22T00:00:00.000Z",
      updatedAt: "2026-06-22T00:00:00.000Z",
    });
    expect(importedConnection.displayName).toBe("Imported");
    expect(snapshot.config.connections).toBe(connections);
    expect(snapshot).toEqual({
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
    });
    expect(objectPage()).toEqual({
      rows: [],
      isTruncated: false,
      loading: false,
      status: "Ready.",
      fullyLoaded: true,
    });
  });
});
