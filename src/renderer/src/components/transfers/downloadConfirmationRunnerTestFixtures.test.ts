import { describe, expect, it } from "vitest";
import {
  connectionId,
  downloadDialog,
  objectPage,
  operationId,
  operationReport,
  snapshotWithConfig,
  source,
  tabId,
} from "./downloadConfirmationRunnerTestFixtures.js";

describe("downloadConfirmationRunnerTestFixtures", () => {
  it("keeps source and dialog fixture contracts stable", () => {
    expect(connectionId).toBe("connection-1");
    expect(tabId).toBe("tab-1");
    expect(source).toEqual({
      tabId,
      connectionId,
      bucket: "example-backups",
      prefix: "",
    });
    expect(downloadDialog()).toEqual({
      kind: "download",
      keys: ["manifest.json"],
      prefixes: [],
      source,
      destination: "",
      destinationKind: "directory",
      conflictPolicy: "rename",
      rememberDefault: false,
      alwaysAsk: false,
    });
    expect(downloadDialog({ destination: "/tmp/downloads", rememberDefault: true })).toEqual({
      kind: "download",
      keys: ["manifest.json"],
      prefixes: [],
      source,
      destination: "/tmp/downloads",
      destinationKind: "directory",
      conflictPolicy: "rename",
      rememberDefault: true,
      alwaysAsk: false,
    });
  });

  it("keeps object-page and snapshot fixture contracts stable", () => {
    expect(objectPage()).toEqual({
      rows: [
        {
          id: "object:manifest.json",
          type: "object",
          key: "manifest.json",
          displayName: "manifest.json",
        },
      ],
      isTruncated: false,
      loading: false,
      status: "Loaded manifest.",
      fullyLoaded: true,
    });
    expect(snapshotWithConfig({ defaultDownloadDirectory: "/tmp/downloads" })).toEqual({
      config: {
        alwaysAskDownloadDirectory: false,
        defaultDownloadDirectory: "/tmp/downloads",
      },
    });
    expect(
      snapshotWithConfig({
        alwaysAskDownloadDirectory: true,
        defaultDownloadDirectory: undefined,
      }),
    ).toEqual({
      config: {
        alwaysAskDownloadDirectory: true,
        defaultDownloadDirectory: undefined,
      },
    });
  });

  it("keeps operation report fixture contracts stable", () => {
    expect(operationId).toBe("operation-1");
    expect(operationReport()).toEqual({
      id: operationId,
      kind: "download",
      status: "queued",
      createdAt: "2026-06-21T12:00:00.000Z",
      updatedAt: "2026-06-21T12:00:00.000Z",
      summary: "Download queued.",
      itemCount: 1,
      succeeded: 0,
      failed: 0,
      canceled: 0,
      details: [],
    });
  });
});
