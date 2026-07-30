import { afterEach, describe, expect, it } from "vitest";
import type { AppState, ConnectionId, RendererSnapshot, TabId } from "../../../shared/types.js";
import {
  INITIAL_RENDERER_SNAPSHOT_STATE,
  rendererSnapshotStore,
  resetRendererSnapshot,
  setRendererSnapshot,
} from "./rendererSnapshotStore.js";

const connectionId = "connection-1" as ConnectionId;
const tabId = "tab-1" as TabId;

describe("rendererSnapshotStore", () => {
  afterEach(() => {
    resetRendererSnapshot();
  });

  it("updates and resets the renderer snapshot", () => {
    const snapshot = makeSnapshot();

    setRendererSnapshot(snapshot);

    expect(rendererSnapshotStore.state).toEqual({ snapshot });

    resetRendererSnapshot();

    expect(rendererSnapshotStore.state).toEqual(INITIAL_RENDERER_SNAPSHOT_STATE);
  });

  it("preserves the current state object for no-op functional updates", () => {
    setRendererSnapshot(makeSnapshot());
    const previous = rendererSnapshotStore.state;

    setRendererSnapshot((current) => current);

    expect(rendererSnapshotStore.state).toBe(previous);
  });

  it("returns to the initial state when a functional update clears the snapshot", () => {
    setRendererSnapshot(makeSnapshot());

    setRendererSnapshot(() => undefined);

    expect(rendererSnapshotStore.state).toEqual(INITIAL_RENDERER_SNAPSHOT_STATE);
  });
});

function makeSnapshot(): RendererSnapshot {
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
          maskedAccessKeyId: "AKIA...TEST",
          skipTlsVerify: false,
          acceptedHttpWarning: true,
          acceptedTlsWarning: false,
          pinnedBuckets: ["example-backups"],
          bucketRegions: {},
          status: "verified",
          secretStorage: "keyring",
          createdAt: "2026-06-06T00:00:00.000Z",
          updatedAt: "2026-06-06T00:00:00.000Z",
        },
      ],
    },
    state: makeState(),
    capabilities: {
      keyringAvailable: true,
      importAwsReadable: true,
      importRcloneReadable: false,
      desktopIntegration: "electron-shell",
      warnings: [],
    },
    diagnostics: [],
    transfers: [],
  };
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
