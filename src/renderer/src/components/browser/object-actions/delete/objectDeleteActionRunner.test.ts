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
  return confirmDeleteDialogState(
    source,
    { keys: [objectRow.key], prefixes: [] },
    [objectRow],
    1,
    "unversioned",
  );
}

function prefixDialog() {
  return confirmDeleteDialogState(
    source,
    { keys: [], prefixes: [prefixRow.key] },
    [prefixRow],
    2,
    "unversioned",
  );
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

  it("opens immediately, then applies the matching versioning result", async () => {
    const versioning = Promise.withResolvers<string | undefined>();
    const harness = createHarness({
      api: { bucketVersioning: vi.fn<BucketVersioning>(() => versioning.promise) },
    });

    const request = harness.actions.requestDelete();

    expect(harness.dialog).toMatchObject({
      kind: "confirm-delete",
      keys: [objectRow.key],
      prefixes: [prefixRow.key],
      source,
      versioningStatus: "checking",
    });
    expect(harness.api.bucketVersioning).toHaveBeenCalledWith(connectionId, "example-backups");

    versioning.resolve("Enabled");
    await request;

    expect(harness.dialog).toMatchObject({
      kind: "confirm-delete",
      plan: { versioningWarning },
      versioningStatus: "versioned",
    });
  });

  it("keeps failed versioning checks explicit instead of assuming unversioned", async () => {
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
      plan: { versioningWarning: expect.stringContaining("could not be checked") },
      versioningStatus: "unknown",
    });
  });

  it("ignores out-of-order versioning results from older attempts", async () => {
    const first = Promise.withResolvers<string | undefined>();
    const second = Promise.withResolvers<string | undefined>();
    const harness = createHarness({
      api: {
        bucketVersioning: vi
          .fn<BucketVersioning>()
          .mockImplementationOnce(() => first.promise)
          .mockImplementationOnce(() => second.promise),
      },
    });

    const firstRequest = harness.actions.requestDelete([objectRow], source);
    const firstAttempt = harness.dialog.kind === "confirm-delete" ? harness.dialog.attemptId : -1;
    const secondRequest = harness.actions.requestDelete([prefixRow], source);
    const secondAttempt = harness.dialog.kind === "confirm-delete" ? harness.dialog.attemptId : -1;
    expect(secondAttempt).toBeGreaterThan(firstAttempt);

    second.resolve(undefined);
    await secondRequest;
    expect(harness.dialog).toMatchObject({
      attemptId: secondAttempt,
      prefixes: [prefixRow.key],
      versioningStatus: "unversioned",
    });

    first.resolve("Enabled");
    await firstRequest;
    expect(harness.dialog).toMatchObject({
      attemptId: secondAttempt,
      plan: { versioningWarning: undefined },
      versioningStatus: "unversioned",
    });
  });

  it("keeps the captured rows when selection changes during versioning lookup", async () => {
    const versioning = Promise.withResolvers<string | undefined>();
    const selectedRows = [objectRow];
    const harness = createHarness({
      api: { bucketVersioning: vi.fn<BucketVersioning>(() => versioning.promise) },
      selectedRows,
    });

    const request = harness.actions.requestDelete();
    selectedRows.splice(0, 1, prefixRow);
    versioning.resolve(undefined);
    await request;

    expect(harness.dialog).toMatchObject({
      keys: [objectRow.key],
      prefixes: [],
      rows: [objectRow],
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

  it("closes the matching attempt when its captured location changes", async () => {
    const harness = createHarness({
      latestActiveTab: () => activeTab({ bucket: "other-bucket" }),
    });

    await harness.actions.requestDelete();

    expect(harness.api.bucketVersioning).toHaveBeenCalledOnce();
    expect(harness.setDialog).toHaveBeenCalled();
    expect(vi.mocked(harness.api.bucketVersioning).mock.invocationCallOrder[0]!).toBeLessThan(
      vi.mocked(harness.latestActiveTab).mock.invocationCallOrder[0]!,
    );
    expect(harness.dialog).toEqual({ kind: "none" });
    expect(harness.page.status).toBe(
      "Delete location changed. Reopen the delete request from the current location.",
    );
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
      [objectRow, prefixRow],
      3,
      "unversioned",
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
    expect(harness.page.status).toBe(
      "Delete location changed. Reopen the delete request from the current location.",
    );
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
    expect(harness.page.status).toBe("Ready.");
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
    expect(harness.page.status).toBe(
      "Delete location changed. Reopen the delete request from the current location.",
    );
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

  it("does not attach a queue failure to a newer delete attempt", async () => {
    const newerDialog = prefixDialog();
    const harness = createHarness({
      dialog: objectDialog(),
      api: {
        startDelete: vi.fn<StartDelete>(async () => {
          harness.setDialog(newerDialog);
          throw new Error("Older queue unavailable.");
        }),
      },
    });

    await harness.actions.confirmDelete();

    expect(harness.dialog).toBe(newerDialog);
    expect(harness.dialog).not.toHaveProperty("error");
  });
});
