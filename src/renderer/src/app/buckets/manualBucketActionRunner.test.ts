import { describe, expect, it, vi } from "vitest";
import type { BrowseTabState, ConnectionId } from "../../../../shared/types.js";
import { deferred } from "../../test/appTestAsync.js";
import { type UpdateConnection, createHarness } from "./manualBucketActionRunnerHarness.js";
import {
  activeTab,
  connection,
  connectionId,
  manualBucketDialog,
  rendererSnapshot,
  source,
} from "./manualBucketActionRunnerTestFixtures.js";
import { STALE_MANUAL_BUCKET_STATUS } from "./manualBucketState.js";

describe("manualBucketActionRunner", () => {
  it("opens manual bucket dialogs only from active connection tabs", () => {
    const harness = createHarness();

    harness.actions.openManualBucketDialog();

    expect(harness.dialog).toEqual({
      kind: "manual-bucket",
      bucket: "",
      origin: "sidebar",
      source,
    });

    const paletteHarness = createHarness();
    paletteHarness.actions.openManualBucketDialog("command-palette");
    expect(paletteHarness.dialog).toEqual({
      kind: "manual-bucket",
      bucket: "",
      origin: "command-palette",
      source,
    });

    const noSource = createHarness({ activeTab: undefined });
    noSource.actions.openManualBucketDialog();

    expect(noSource.dialog).toEqual({ kind: "none" });
  });

  it("saves new manual buckets, refreshes visibility, and closes the dialog", async () => {
    const updatedSnapshot = rendererSnapshot([
      connection({ pinnedBuckets: ["example-backups", "logs"] }),
    ]);
    const harness = createHarness({
      api: { updateConnection: vi.fn<UpdateConnection>(async () => updatedSnapshot) },
      dialog: manualBucketDialog("s3://logs/archive/"),
    });

    await harness.actions.saveManualBucket();

    expect(harness.api.updateConnection).toHaveBeenCalledWith({
      id: connectionId,
      pinnedBuckets: ["example-backups", "logs"],
    });
    expect(harness.appliedSnapshots).toEqual([updatedSnapshot]);
    expect(harness.loadBucketsWithVisibleBucket).toHaveBeenCalledWith(
      connectionId,
      "logs",
      "unverified",
      { source },
    );
    expect(harness.chooseBucket).not.toHaveBeenCalled();
    expect(harness.dialog).toEqual({ kind: "none" });
    expect(harness.page.status).toBe("Pinned bucket logs for this connection.");
  });

  it("skips manual bucket saves outside active manual bucket dialogs", async () => {
    const harness = createHarness();

    await harness.actions.saveManualBucket(true);

    expect(harness.api.updateConnection).not.toHaveBeenCalled();
    expect(harness.loadBucketsWithVisibleBucket).not.toHaveBeenCalled();
    expect(harness.chooseBucket).not.toHaveBeenCalled();
    expect(harness.dialog).toEqual({ kind: "none" });
  });

  it("skips invalid manual bucket input without closing the dialog", async () => {
    const dialog = manualBucketDialog("s3://reports%2Farchive/path");
    const harness = createHarness({ dialog });

    await harness.actions.saveManualBucket(true);

    expect(harness.api.updateConnection).not.toHaveBeenCalled();
    expect(harness.loadBucketsWithVisibleBucket).not.toHaveBeenCalled();
    expect(harness.chooseBucket).not.toHaveBeenCalled();
    expect(harness.dialog).toBe(dialog);
    expect(harness.page.status).toBe("Ready.");
  });

  it("closes stale manual bucket dialogs when the source connection disappears", async () => {
    const harness = createHarness({
      dialog: manualBucketDialog("logs"),
      snapshot: rendererSnapshot([connection({ id: "other-connection" as ConnectionId })]),
    });
    harness.bucketListNotice = { kind: "error", message: "Previous bucket error." };

    await harness.actions.saveManualBucket(true);

    expect(harness.api.updateConnection).not.toHaveBeenCalled();
    expect(harness.loadBucketsWithVisibleBucket).not.toHaveBeenCalled();
    expect(harness.chooseBucket).not.toHaveBeenCalled();
    expect(harness.dialog).toEqual({ kind: "none" });
    expect(harness.bucketListNotice).toBeUndefined();
  });

  it("refreshes and opens already pinned manual buckets without rewriting config", async () => {
    const harness = createHarness({
      dialog: manualBucketDialog("logs"),
      snapshot: rendererSnapshot([connection({ pinnedBuckets: ["example-backups", "logs"] })]),
    });

    await harness.actions.saveManualBucket(true);

    expect(harness.api.updateConnection).not.toHaveBeenCalled();
    expect(harness.loadBucketsWithVisibleBucket).toHaveBeenCalledWith(
      connectionId,
      "logs",
      "unverified",
      { source },
    );
    expect(harness.dialog).toEqual({ kind: "none" });
    expect(harness.chooseBucket).toHaveBeenCalledWith("logs");
  });

  it("keeps the pending dialog mounted until Save and Open reaches the workspace", async () => {
    const openGate = deferred<void>();
    const dialog = manualBucketDialog("logs");
    const harness = createHarness({
      chooseBucket: async () => openGate.promise,
      dialog,
      snapshot: rendererSnapshot([connection({ pinnedBuckets: ["example-backups", "logs"] })]),
    });

    const save = harness.actions.saveManualBucket(true);

    await vi.waitFor(() => expect(harness.chooseBucket).toHaveBeenCalledWith("logs"));
    expect(harness.dialog).toBe(dialog);

    openGate.resolve(undefined);
    await save;

    expect(harness.dialog).toEqual({ kind: "none" });
  });
  it("closes stale dialogs before save when source context is no longer active", async () => {
    const harness = createHarness({
      dialog: manualBucketDialog("logs"),
      latestActiveTab: () => activeTab({ connectionId: "other-connection" as ConnectionId }),
    });
    harness.bucketListNotice = { kind: "error", message: "Previous bucket error." };

    await harness.actions.saveManualBucket();

    expect(harness.api.updateConnection).not.toHaveBeenCalled();
    expect(harness.loadBucketsWithVisibleBucket).not.toHaveBeenCalled();
    expect(harness.dialog).toEqual({ kind: "none" });
    expect(harness.bucketListNotice).toBeUndefined();
    expect(harness.page.status).toBe(STALE_MANUAL_BUCKET_STATUS);
  });

  it("closes stale dialogs after config snapshots switch active tabs", async () => {
    const staleSnapshot = rendererSnapshot(
      [connection({ pinnedBuckets: ["example-backups", "logs"] })],
      activeTab({ connectionId: "other-connection" as ConnectionId }),
    );
    const harness = createHarness({
      api: { updateConnection: vi.fn<UpdateConnection>(async () => staleSnapshot) },
      dialog: manualBucketDialog("logs"),
    });

    await harness.actions.saveManualBucket(true);

    expect(harness.appliedSnapshots).toEqual([staleSnapshot]);
    expect(harness.loadBucketsWithVisibleBucket).not.toHaveBeenCalled();
    expect(harness.chooseBucket).not.toHaveBeenCalled();
    expect(harness.dialog).toEqual({ kind: "none" });
    expect(harness.page.status).toBe(STALE_MANUAL_BUCKET_STATUS);
  });

  it("closes stale dialogs after visible-bucket refreshes switch active tabs", async () => {
    const latestActiveTab = vi
      .fn<() => BrowseTabState | undefined>()
      .mockReturnValueOnce(activeTab())
      .mockReturnValue(activeTab({ connectionId: "other-connection" as ConnectionId }));
    const harness = createHarness({
      dialog: manualBucketDialog("logs"),
      latestActiveTab,
      snapshot: rendererSnapshot([connection({ pinnedBuckets: ["example-backups", "logs"] })]),
    });

    await harness.actions.saveManualBucket(true);

    expect(harness.api.updateConnection).not.toHaveBeenCalled();
    expect(harness.loadBucketsWithVisibleBucket).toHaveBeenCalledOnce();
    expect(harness.chooseBucket).not.toHaveBeenCalled();
    expect(harness.dialog).toEqual({ kind: "none" });
    expect(harness.page.status).toBe(STALE_MANUAL_BUCKET_STATUS);
  });

  it("keeps save failures on the manual bucket dialog", async () => {
    const dialog = manualBucketDialog("logs");
    const harness = createHarness({
      api: {
        updateConnection: vi.fn<UpdateConnection>(async () => {
          throw new Error("Config file is read-only.");
        }),
      },
      dialog,
    });

    await harness.actions.saveManualBucket();

    expect(harness.dialog).toEqual({
      ...dialog,
      error: "Manual bucket save failed: Config file is read-only.",
    });
    expect(harness.loadBucketsWithVisibleBucket).not.toHaveBeenCalled();
    expect(harness.chooseBucket).not.toHaveBeenCalled();
    expect(harness.page.status).toBe("Manual bucket save failed: Config file is read-only.");
  });

  it("lets save-and-open navigation failures surface outside manual save handling", async () => {
    const harness = createHarness({
      chooseBucket: vi.fn<(bucket: string) => Promise<void>>(async () => {
        throw new Error("State store unavailable.");
      }),
      dialog: manualBucketDialog("logs"),
    });

    await expect(harness.actions.saveManualBucket(true)).rejects.toThrow(
      "State store unavailable.",
    );

    expect(harness.dialog).toEqual({ kind: "none" });
    expect(harness.page.status).toBe("Ready.");
  });
});
