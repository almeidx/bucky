import { describe, expect, it, vi } from "vitest";
import {
  activeTab,
  connectionId,
  createHarness,
  objectRow,
  prefixRow,
  source,
  type BucketVersioning,
} from "./objectDeleteActionRunnerTestHelpers.js";

describe("objectDeleteActionRunner request", () => {
  it("ignores delete requests without a source or rows", async () => {
    const noSource = createHarness({ activeTab: undefined });

    await noSource.actions.requestDelete();

    expect(noSource.api.bucketVersioning).not.toHaveBeenCalled();
    expect(noSource.dialog).toEqual({ kind: "none" });

    const noRows = createHarness({ selectedRows: [] });

    await noRows.actions.requestDelete();

    expect(noRows.api.bucketVersioning).not.toHaveBeenCalled();
    expect(noRows.dialog).toEqual({ kind: "none" });
  });

  it("opens a versioned delete confirmation from bucket versioning", async () => {
    const harness = createHarness({
      api: { bucketVersioning: vi.fn<BucketVersioning>(async () => "Enabled") },
    });

    await harness.actions.requestDelete();

    expect(harness.api.bucketVersioning).toHaveBeenCalledWith(connectionId, "example-backups");
    expect(harness.dialog).toMatchObject({
      kind: "confirm-delete",
      keys: [objectRow.key],
      prefixes: [prefixRow.key],
      source,
      plan: {
        versioningWarning:
          "This bucket appears versioned. Delete creates a delete marker and does not purge previous versions.",
      },
    });
  });

  it("uses explicit rows and source when requesting delete from a context menu", async () => {
    const contextSource = { ...source, bucket: "archive-bucket", prefix: "archive/" };
    const harness = createHarness({
      latestActiveTab: () =>
        activeTab({ bucket: contextSource.bucket, prefix: contextSource.prefix }),
    });

    await harness.actions.requestDelete([objectRow], contextSource);

    expect(harness.api.bucketVersioning).toHaveBeenCalledWith(connectionId, "archive-bucket");
    expect(harness.dialog).toMatchObject({
      kind: "confirm-delete",
      keys: [objectRow.key],
      prefixes: [],
      source: contextSource,
    });
  });

  it("uses inspector versioning warnings without querying bucket versioning", async () => {
    const harness = createHarness({
      inspector: {
        bucket: source.bucket,
        key: objectRow.key,
        escapedKey: objectRow.key,
        s3Uri: `s3://${source.bucket}/${objectRow.key}`,
        metadata: {},
        versioningWarning: "Versioning is visible.",
      },
    });

    await harness.actions.requestDelete();

    expect(harness.api.bucketVersioning).not.toHaveBeenCalled();
    expect(harness.dialog).toMatchObject({
      kind: "confirm-delete",
      plan: {
        versioningWarning:
          "This bucket appears versioned. Delete creates a delete marker and does not purge previous versions.",
      },
    });
  });

  it("falls back to a non-versioned confirmation when bucket versioning fails", async () => {
    const harness = createHarness({
      api: {
        bucketVersioning: vi.fn<BucketVersioning>(async () => {
          throw new Error("Versioning denied.");
        }),
      },
    });

    await harness.actions.requestDelete();

    expect(harness.dialog).toMatchObject({
      kind: "confirm-delete",
      plan: { versioningWarning: undefined },
    });
  });

  it("records stale selection after versioning resolves", async () => {
    const harness = createHarness({
      latestActiveTab: () => activeTab({ bucket: "other-bucket" }),
    });

    await harness.actions.requestDelete();

    expect(harness.api.bucketVersioning).toHaveBeenCalledOnce();
    expect(harness.setDialog).not.toHaveBeenCalled();
    expect(vi.mocked(harness.api.bucketVersioning).mock.invocationCallOrder[0]!).toBeLessThan(
      vi.mocked(harness.latestActiveTab).mock.invocationCallOrder[0]!,
    );
    expect(harness.dialog).toEqual({ kind: "none" });
    expect(harness.page.status).toBe("Delete selection changed. Select the items again to delete.");
  });
});
