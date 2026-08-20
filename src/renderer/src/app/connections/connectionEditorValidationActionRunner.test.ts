import { describe, expect, it, vi } from "vitest";
import type { ConnectionId, NormalizedError } from "../../../../shared/types.js";
import {
  type Snapshot,
  type TestConnection,
  createHarness,
} from "./connectionEditorActionRunnerHarness.js";
import {
  activeTab,
  connectionId,
  connectionMetadata,
  rendererSnapshot,
  tabId,
  validation,
} from "./connectionEditorActionRunnerTestFixtures.js";

describe("connectionEditorValidationActionRunner", () => {
  it("ignores connection tests without an explicit or edited connection", async () => {
    const harness = createHarness({ dialog: { kind: "none" } });

    await harness.actions.testConnectionFromEditor();

    expect(harness.api.testConnection).not.toHaveBeenCalled();
    expect(harness.setTestingConnectionId).not.toHaveBeenCalled();
  });

  it("tests connections, applies refreshed snapshots, and refreshes active buckets", async () => {
    const refreshedConnection = connectionMetadata({ displayName: "Refreshed AWS" });
    const snapshot = rendererSnapshot([refreshedConnection], activeTab());
    const harness = createHarness({
      api: { snapshot: vi.fn<Snapshot>(async () => snapshot) },
      dialog: { kind: "connection", connection: connectionMetadata(), validation },
    });

    await harness.actions.testConnectionFromEditor();

    expect(harness.api.testConnection).toHaveBeenCalledWith(connectionId);
    expect(harness.appliedSnapshots).toEqual([snapshot]);
    expect(harness.dialog).toEqual({
      announceValidation: true,
      kind: "connection",
      connection: refreshedConnection,
      validation,
      testing: false,
    });
    expect(harness.loadBuckets).toHaveBeenCalledWith(connectionId, {
      source: { tabId, connectionId },
    });
    expect(harness.testingConnectionId).toBeUndefined();
    expect(harness.setTestingConnectionId).toHaveBeenNthCalledWith(1, connectionId);
    expect(harness.setTestingConnectionId).toHaveBeenCalledTimes(2);
  });

  it("refreshes active buckets without source options when no active tab was captured", async () => {
    const snapshot = rendererSnapshot([connectionMetadata()], activeTab());
    const harness = createHarness({
      activeTab: undefined,
      api: { snapshot: vi.fn<Snapshot>(async () => snapshot) },
      dialog: { kind: "connection", connection: connectionMetadata(), validation },
    });

    await harness.actions.testConnectionFromEditor();

    expect(harness.appliedSnapshots).toEqual([snapshot]);
    expect(harness.loadBuckets).toHaveBeenCalledWith(connectionId, {});
  });

  it("does not refresh buckets when the live active connection source changes during testing", async () => {
    // The tab moves while `testConnection` is in flight, which is the only way
    // the source captured when the action started can go stale.
    let moved = false;
    const harness = createHarness({
      api: {
        snapshot: vi.fn<Snapshot>(async () =>
          rendererSnapshot([connectionMetadata()], activeTab()),
        ),
        testConnection: vi.fn<TestConnection>(async () => {
          moved = true;
          return validation;
        }),
      },
      dialog: { kind: "connection", connection: connectionMetadata(), validation },
      latestActiveTab: () =>
        moved ? activeTab({ connectionId: "other-connection" as ConnectionId }) : activeTab(),
    });

    await harness.actions.testConnectionFromEditor();

    expect(harness.appliedSnapshots).toHaveLength(1);
    expect(harness.loadBuckets).not.toHaveBeenCalled();
  });

  it("surfaces snapshot refresh failures after successful connection tests", async () => {
    const connection = connectionMetadata();
    const harness = createHarness({
      api: {
        snapshot: vi.fn<Snapshot>(async () => {
          throw new Error("Snapshot unavailable.");
        }),
      },
      dialog: { kind: "connection", connection },
    });

    await harness.actions.testConnectionFromEditor();

    expect(harness.dialog).toEqual({
      announceValidation: true,
      kind: "connection",
      connection,
      validation,
      validationRefreshError: "Connection snapshot refresh failed: Snapshot unavailable.",
      testing: false,
    });
    expect(harness.appliedSnapshots).toEqual([]);
    expect(harness.loadBuckets).not.toHaveBeenCalled();
    expect(harness.page.status).toBe("Connection snapshot refresh failed: Snapshot unavailable.");
    expect(harness.testingConnectionId).toBeUndefined();
  });

  it("surfaces connection test failures without snapshot refreshes", async () => {
    const error: NormalizedError = {
      category: "tls",
      title: "TLS validation failed",
      message: "Certificate rejected.",
      hint: "Check the CA bundle.",
    };
    const connection = connectionMetadata();
    const harness = createHarness({
      api: {
        testConnection: vi.fn<TestConnection>(async () => {
          throw error;
        }),
      },
      dialog: { kind: "connection", connection },
    });

    await harness.actions.testConnectionFromEditor();

    expect(harness.api.snapshot).not.toHaveBeenCalled();
    expect(harness.loadBuckets).not.toHaveBeenCalled();
    expect(harness.dialog).toMatchObject({
      announceValidation: true,
      kind: "connection",
      connection,
      validation: {
        ok: false,
        message: "Certificate rejected.",
        error,
      },
      testing: false,
    });
    expect(harness.page.status).toBe("Connection test failed: Certificate rejected.");
    expect(harness.testingConnectionId).toBeUndefined();
  });

  it("does not apply a late result over a newer dialog or clear another pending connection", async () => {
    let resolveTest: ((result: typeof validation) => void) | undefined;
    const testConnection = vi.fn<TestConnection>(
      () =>
        new Promise((resolve) => {
          resolveTest = resolve;
        }),
    );
    const harness = createHarness({
      api: { testConnection },
      dialog: { kind: "connection", connection: connectionMetadata() },
    });

    const testRequest = harness.actions.testConnectionFromEditor();
    await vi.waitFor(() => expect(resolveTest).toBeDefined());
    harness.setDialog({ kind: "none" });
    const newerConnectionId = "connection-newer" as ConnectionId;
    harness.setTestingConnectionId(newerConnectionId);
    resolveTest?.(validation);
    await testRequest;

    expect(harness.dialog).toEqual({ kind: "none" });
    expect(harness.testingConnectionId).toBe(newerConnectionId);
    expect(harness.appliedSnapshots).toHaveLength(1);
  });
});
