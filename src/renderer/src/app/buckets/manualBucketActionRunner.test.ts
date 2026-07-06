import { describe, expect, it, vi } from "vitest";
import type { ConnectionId } from "../../../../shared/types.js";
import {
  connection,
  connectionId,
  createHarness,
  manualBucketDialog,
  rendererSnapshot,
  source,
  type UpdateConnection,
} from "./manualBucketActionRunnerTestHelpers.js";

describe("manualBucketActionRunner", () => {
  it("opens manual bucket dialogs only from active connection tabs", () => {
    const harness = createHarness();

    harness.actions.openManualBucketDialog();

    expect(harness.dialog).toEqual({ kind: "manual-bucket", bucket: "", source });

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
      dialog: manualBucketDialog("logs/archive/"),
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
});
