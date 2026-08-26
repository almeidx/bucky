import { describe, expect, it, vi } from "vitest";
import type { BrowseTabState, ConnectionId, ObjectRow } from "../../../../../../shared/types.js";
import { createHarness } from "./objectRenameActionRunnerHarness.js";
import {
  activeTab,
  connectionId,
  objectRow,
  operationReport,
  renameDialog,
  source,
} from "./objectRenameActionRunnerTestFixtures.js";
import type { StartRename } from "./objectRenameActionRunnerTestTypes.js";

const RENAME_SELECTION_CHANGED_STATUS =
  "Rename selection changed. Select the items again to rename or move.";

function rejectingStartRename() {
  return vi.fn<StartRename>(async () => {
    throw new Error("Queue unavailable.");
  });
}

describe("objectRenameActionRunner", () => {
  it("starts single-object renames, applies optimistic state, and closes matching dialogs", async () => {
    const dialog = renameDialog({ remoteConflictPolicy: "overwrite" });
    const harness = createHarness({ dialog });

    await harness.actions.confirmRename();

    expect(harness.api.startRename).toHaveBeenCalledOnce();
    expect(harness.api.startRename).toHaveBeenCalledWith(
      connectionId,
      expect.objectContaining({
        operation: "move",
        sourceBucket: source.bucket,
        destinationBucket: source.bucket,
        destinationPrefix: source.prefix,
        remoteConflictPolicy: "overwrite",
        items: [
          expect.objectContaining({
            sourceKey: objectRow.key,
            destinationKey: "docs/archive.txt",
            deleteOriginalAfterCopy: true,
          }),
        ],
        prefixItems: [],
      }),
    );
    expect(harness.applyOptimisticSingleObjectRename).toHaveBeenCalledWith(
      dialog,
      objectRow,
      expect.objectContaining({
        items: [expect.objectContaining({ destinationKey: "docs/archive.txt" })],
      }),
    );
    expect(harness.applyOptimisticSingleObjectRename).toHaveBeenCalledOnce();
    expect(harness.dialog).toEqual({ kind: "none" });
  });

  it("starts non-single renames without applying single-object optimistic state", async () => {
    const secondRow = {
      ...objectRow,
      id: "object:docs/notes.txt",
      key: "docs/notes.txt",
      displayName: "notes.txt",
    } satisfies ObjectRow;
    const dialog = renameDialog({
      rows: [objectRow, secondRow],
      destinationPrefix: "archive/",
      singleObjectName: undefined,
    });
    const harness = createHarness({ dialog });

    await harness.actions.confirmRename();

    expect(harness.api.startRename).toHaveBeenCalledOnce();
    expect(harness.api.startRename).toHaveBeenCalledWith(
      connectionId,
      expect.objectContaining({
        items: [
          expect.objectContaining({ sourceKey: "docs/report.txt" }),
          expect.objectContaining({ sourceKey: "docs/notes.txt" }),
        ],
      }),
    );
    expect(harness.applyOptimisticSingleObjectRename).not.toHaveBeenCalled();
    expect(harness.dialog).toEqual({ kind: "none" });
  });

  it("ignores non-rename dialogs", async () => {
    const harness = createHarness({ dialog: { kind: "none" } });

    await harness.actions.confirmRename();

    expect(harness.latestActiveTab).not.toHaveBeenCalled();
    expect(harness.api.startRename).not.toHaveBeenCalled();
    expect(harness.applyOptimisticSingleObjectRename).not.toHaveBeenCalled();
    expect(harness.setDialog).not.toHaveBeenCalled();
    expect(harness.setObjectPage).not.toHaveBeenCalled();
    expect(harness.dialog).toEqual({ kind: "none" });
  });

  it.each([
    {
      caseName: "closes stale rename dialogs before starting rename requests",
      latestActiveTab: () => activeTab({ prefix: "archive/" }),
    },
    {
      caseName: "closes stale rename dialogs when there is no active tab",
      latestActiveTab: () => undefined,
    },
  ] satisfies { caseName: string; latestActiveTab: () => BrowseTabState | undefined }[])(
    "$caseName",
    async ({ latestActiveTab }) => {
      const harness = createHarness({ dialog: renameDialog(), latestActiveTab });

      await harness.actions.confirmRename();

      expect(harness.api.startRename).not.toHaveBeenCalled();
      expect(harness.applyOptimisticSingleObjectRename).not.toHaveBeenCalled();
      expect(harness.dialog).toEqual({ kind: "none" });
      expect(harness.page.status).toBe(RENAME_SELECTION_CHANGED_STATUS);
    },
  );

  it("preserves disabled single-object rename dialogs without starting requests", async () => {
    const dialog = renameDialog({ singleObjectName: "report.txt" });
    const harness = createHarness({ dialog });

    await harness.actions.confirmRename();

    expect(harness.api.startRename).not.toHaveBeenCalled();
    expect(harness.applyOptimisticSingleObjectRename).not.toHaveBeenCalled();
    expect(harness.dialog).toBe(dialog);
    expect(harness.page.status).toBe("Ready.");
  });

  it("records active rename start failures without closing the dialog", async () => {
    const dialog = renameDialog();
    const harness = createHarness({ api: { startRename: rejectingStartRename() }, dialog });

    await harness.actions.confirmRename();

    expect(harness.applyOptimisticSingleObjectRename).not.toHaveBeenCalled();
    expect(harness.dialog).toEqual({
      ...dialog,
      error: "Rename start failed: Queue unavailable.",
    });
    expect(harness.page.status).toBe("Rename start failed: Queue unavailable.");
  });

  it("deduplicates a pending attempt and never closes a replacement dialog", async () => {
    const renameStart = Promise.withResolvers<ReturnType<typeof operationReport>>();
    const startRename = vi.fn<StartRename>(() => renameStart.promise);
    const original = renameDialog();
    const replacement = renameDialog();
    const harness = createHarness({ api: { startRename }, dialog: original });

    const first = harness.actions.confirmRename();
    const duplicate = harness.actions.confirmRename();
    expect(startRename).toHaveBeenCalledOnce();

    harness.setDialog(replacement);
    renameStart.resolve(operationReport());
    await Promise.all([first, duplicate]);

    expect(harness.dialog).toBe(replacement);
  });

  it("never writes an older attempt failure into a replacement dialog", async () => {
    const renameStart = Promise.withResolvers<ReturnType<typeof operationReport>>();
    const startRename = vi.fn<StartRename>(() => renameStart.promise);
    const replacement = renameDialog();
    const harness = createHarness({ api: { startRename }, dialog: renameDialog() });

    const pending = harness.actions.confirmRename();
    harness.setDialog(replacement);
    renameStart.reject(new Error("Old request failed."));
    await pending;

    expect(harness.dialog).toBe(replacement);
    expect(harness.dialog).not.toHaveProperty("error");
  });

  it("closes stale dialogs instead of surfacing failures after start requests reject", async () => {
    const latestActiveTab = vi
      .fn<() => BrowseTabState | undefined>()
      .mockReturnValueOnce(activeTab())
      .mockReturnValue(activeTab({ connectionId: "other-connection" as ConnectionId }));
    const harness = createHarness({
      api: { startRename: rejectingStartRename() },
      dialog: renameDialog(),
      latestActiveTab,
    });

    await harness.actions.confirmRename();

    expect(harness.applyOptimisticSingleObjectRename).not.toHaveBeenCalled();
    expect(latestActiveTab).toHaveBeenCalledTimes(2);
    expect(harness.dialog).toEqual({ kind: "none" });
    expect(harness.page.status).toBe(RENAME_SELECTION_CHANGED_STATUS);
  });

  it("does not apply a failed request to a later dialog attempt", async () => {
    const renameStart = Promise.withResolvers<Awaited<ReturnType<StartRename>>>();
    const harness = createHarness({
      api: { startRename: vi.fn<StartRename>(() => renameStart.promise) },
      dialog: renameDialog(),
    });

    const pendingConfirmation = harness.actions.confirmRename();
    await vi.waitFor(() => expect(harness.api.startRename).toHaveBeenCalledOnce());
    const laterDialog = renameDialog({
      destinationPrefix: "later/",
      singleObjectName: "later.txt",
    });
    harness.setDialog(laterDialog);
    renameStart.reject(new Error("Queue unavailable."));
    await pendingConfirmation;

    expect(harness.dialog).toBe(laterDialog);
    expect(harness.page.status).toBe("Ready.");
  });
});
