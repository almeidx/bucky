import { describe, expect, it, vi } from "vitest";
import type { ConnectionId } from "../../../../../../shared/types.js";
import { confirmDeleteDialogState } from "./objectDeleteState.js";
import { objectPage } from "./objectDeleteActionRunnerTestFixtures.js";
import { createHarness } from "./objectDeleteActionRunnerHarness.js";
import {
  activeTab,
  connectionId,
  objectRow,
  operationReport,
  prefixRow,
  source,
} from "./objectDeleteActionRunnerTestFixtures.js";
import type { BucketVersioning, StartDelete } from "./objectDeleteActionRunnerTestTypes.js";

const versioningWarning =
  "This bucket appears versioned. Delete creates a delete marker and does not purge previous versions.";

function objectDialog() {
  return confirmDeleteDialogState(source, { keys: [objectRow.key], prefixes: [] }, false);
}

function prefixDialog() {
  return confirmDeleteDialogState(source, { keys: [], prefixes: [prefixRow.key] }, false);
}

function movedActiveTab() {
  return vi
    .fn<() => ReturnType<typeof activeTab> | undefined>()
    .mockReturnValueOnce(activeTab())
    .mockReturnValue(activeTab({ connectionId: "other-connection" as ConnectionId }));
}

function rejectingStartDelete() {
  return vi.fn<StartDelete>(async () => {
    throw new Error("Queue unavailable.");
  });
}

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

  it.each([
    {
      name: "bucket versioning results",
      harnessOptions: () => ({
        api: { bucketVersioning: vi.fn<BucketVersioning>(async () => "Enabled") },
      }),
      expectedVersioningCalls: [[connectionId, "example-backups"]],
      expectedWarning: versioningWarning as string | undefined,
    },
    {
      name: "inspector versioning warnings without querying bucket versioning",
      harnessOptions: () => ({
        inspector: {
          bucket: source.bucket,
          key: objectRow.key,
          escapedKey: objectRow.key,
          s3Uri: `s3://${source.bucket}/${objectRow.key}`,
          metadata: {},
          versioningWarning: "Versioning is visible.",
        },
      }),
      expectedVersioningCalls: [] as unknown[][],
      expectedWarning: versioningWarning as string | undefined,
    },
    {
      name: "a failed bucket versioning lookup",
      harnessOptions: () => ({
        api: {
          bucketVersioning: vi.fn<BucketVersioning>(async () => {
            throw new Error("Versioning denied.");
          }),
        },
      }),
      expectedVersioningCalls: [[connectionId, "example-backups"]],
      expectedWarning: undefined as string | undefined,
    },
  ])(
    "opens a delete confirmation from $name",
    async ({ harnessOptions, expectedVersioningCalls, expectedWarning }) => {
      const harness = createHarness(harnessOptions());

      await harness.actions.requestDelete();

      expect(vi.mocked(harness.api.bucketVersioning).mock.calls).toEqual(expectedVersioningCalls);
      expect(harness.dialog).toMatchObject({
        kind: "confirm-delete",
        keys: [objectRow.key],
        prefixes: [prefixRow.key],
        source,
        plan: { versioningWarning: expectedWarning },
      });
    },
  );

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

describe("objectDeleteActionRunner confirm", () => {
  it("ignores non-confirm-delete dialogs", async () => {
    const harness = createHarness({ dialog: { kind: "none" } });

    await harness.actions.confirmDelete();

    expect(harness.latestActiveTab).not.toHaveBeenCalled();
    expect(harness.api.startDelete).not.toHaveBeenCalled();
    expect(harness.applyOptimisticDelete).not.toHaveBeenCalled();
    expect(harness.setDialog).not.toHaveBeenCalled();
    expect(harness.setObjectPage).not.toHaveBeenCalled();
    expect(harness.dialog).toEqual({ kind: "none" });
    expect(harness.page).toEqual(objectPage());
  });

  it("starts delete, applies optimistic state, and closes the matching dialog", async () => {
    const dialog = confirmDeleteDialogState(
      source,
      { keys: [objectRow.key], prefixes: [prefixRow.key] },
      false,
    );
    const harness = createHarness({ dialog: { ...dialog, typed: prefixRow.key } });

    await harness.actions.confirmDelete();

    expect(harness.api.startDelete).toHaveBeenCalledOnce();
    expect(harness.api.startDelete).toHaveBeenCalledWith({
      connectionId,
      bucket: source.bucket,
      keys: [objectRow.key],
      prefixes: [prefixRow.key],
    });
    expect(harness.applyOptimisticDelete).toHaveBeenCalledWith(
      source,
      [objectRow.key],
      [prefixRow.key],
    );
    expect(harness.applyOptimisticDelete).toHaveBeenCalledOnce();
    expect(harness.dialog).toEqual({ kind: "none" });
  });

  it("does not start delete for stale confirmation dialogs", async () => {
    const harness = createHarness({
      dialog: objectDialog(),
      latestActiveTab: () => activeTab({ connectionId: "other-connection" as ConnectionId }),
    });

    await harness.actions.confirmDelete();

    expect(harness.api.startDelete).not.toHaveBeenCalled();
    expect(harness.applyOptimisticDelete).not.toHaveBeenCalled();
    expect(harness.dialog).toEqual({ kind: "none" });
    expect(harness.page.status).toBe("Delete selection changed. Select the items again to delete.");
  });

  it("preserves a typed confirmation until it is submittable", async () => {
    const dialog = prefixDialog();
    const harness = createHarness({ dialog });

    await harness.actions.confirmDelete();

    expect(harness.api.startDelete).not.toHaveBeenCalled();
    expect(harness.dialog).toBe(dialog);
  });

  it("records active delete start failures", async () => {
    const dialog = objectDialog();
    const harness = createHarness({ api: { startDelete: rejectingStartDelete() }, dialog });

    await harness.actions.confirmDelete();

    expect(harness.dialog).toEqual({
      ...dialog,
      error: "Delete start failed: Queue unavailable.",
    });
    expect(harness.page.status).toBe("Delete start failed: Queue unavailable.");
    expect(harness.applyOptimisticDelete).not.toHaveBeenCalled();
  });

  it("closes stale dialogs instead of surfacing failures after start requests reject", async () => {
    const latestActiveTab = movedActiveTab();
    const harness = createHarness({
      api: { startDelete: rejectingStartDelete() },
      dialog: objectDialog(),
      latestActiveTab,
    });

    await harness.actions.confirmDelete();

    expect(harness.applyOptimisticDelete).not.toHaveBeenCalled();
    expect(latestActiveTab).toHaveBeenCalledTimes(2);
    expect(harness.dialog).toEqual({ kind: "none" });
    expect(harness.page.status).toBe("Delete selection changed. Select the items again to delete.");
  });

  it("skips optimistic delete when the source changes after delete starts", async () => {
    const harness = createHarness({ dialog: objectDialog(), latestActiveTab: movedActiveTab() });

    await harness.actions.confirmDelete();

    expect(harness.api.startDelete).toHaveBeenCalledWith({
      connectionId,
      bucket: source.bucket,
      keys: [objectRow.key],
      prefixes: [],
    });
    expect(harness.applyOptimisticDelete).not.toHaveBeenCalled();
    expect(harness.dialog).toEqual({ kind: "none" });
  });

  it("preserves newer delete dialogs when closing the completed request", async () => {
    const newerDialog = prefixDialog();
    const harness = createHarness({
      dialog: objectDialog(),
      api: {
        startDelete: vi.fn<StartDelete>(async () => {
          harness.setDialog(newerDialog);
          return operationReport();
        }),
      },
    });

    await harness.actions.confirmDelete();

    expect(harness.api.startDelete).toHaveBeenCalledOnce();
    expect(harness.dialog).toBe(newerDialog);
  });
});
