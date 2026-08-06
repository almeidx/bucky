import { describe, expect, it, vi } from "vitest";
import type { ConnectionId } from "../../../../../../shared/types.js";
import { confirmDeleteDialogState } from "./objectDeleteState.js";
import { objectPage } from "./objectDeleteActionRunnerTestFixtures.js";
import {
  activeTab,
  createHarness,
  connectionId,
  objectRow,
  prefixRow,
  source,
  type StartDelete,
} from "./objectDeleteActionRunnerTestHelpers.js";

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
    const dialog = confirmDeleteDialogState(source, { keys: [objectRow.key], prefixes: [] }, false);
    const harness = createHarness({
      dialog,
      latestActiveTab: () => activeTab({ connectionId: "other-connection" as ConnectionId }),
    });

    await harness.actions.confirmDelete();

    expect(harness.api.startDelete).not.toHaveBeenCalled();
    expect(harness.applyOptimisticDelete).not.toHaveBeenCalled();
    expect(harness.dialog).toEqual({ kind: "none" });
    expect(harness.page.status).toBe("Delete selection changed. Select the items again to delete.");
  });

  it("preserves a typed confirmation until it is submittable", async () => {
    const dialog = confirmDeleteDialogState(source, { keys: [], prefixes: [prefixRow.key] }, false);
    const harness = createHarness({ dialog });

    await harness.actions.confirmDelete();

    expect(harness.api.startDelete).not.toHaveBeenCalled();
    expect(harness.dialog).toBe(dialog);
  });

  it("records active delete start failures", async () => {
    const dialog = confirmDeleteDialogState(source, { keys: [objectRow.key], prefixes: [] }, false);
    const harness = createHarness({
      api: {
        startDelete: vi.fn<StartDelete>(async () => {
          throw new Error("Queue unavailable.");
        }),
      },
      dialog,
    });

    await harness.actions.confirmDelete();

    expect(harness.dialog).toEqual({
      ...dialog,
      error: "Delete start failed: Queue unavailable.",
    });
    expect(harness.page.status).toBe("Delete start failed: Queue unavailable.");
    expect(harness.applyOptimisticDelete).not.toHaveBeenCalled();
  });

  it("closes stale dialogs instead of surfacing failures after start requests reject", async () => {
    const dialog = confirmDeleteDialogState(source, { keys: [objectRow.key], prefixes: [] }, false);
    const latestActiveTab = vi
      .fn<() => ReturnType<typeof activeTab> | undefined>()
      .mockReturnValueOnce(activeTab())
      .mockReturnValue(activeTab({ connectionId: "other-connection" as ConnectionId }));
    const harness = createHarness({
      api: {
        startDelete: vi.fn<StartDelete>(async () => {
          throw new Error("Queue unavailable.");
        }),
      },
      dialog,
      latestActiveTab,
    });

    await harness.actions.confirmDelete();

    expect(harness.applyOptimisticDelete).not.toHaveBeenCalled();
    expect(latestActiveTab).toHaveBeenCalledTimes(2);
    expect(harness.dialog).toEqual({ kind: "none" });
    expect(harness.page.status).toBe("Delete selection changed. Select the items again to delete.");
  });

  it("skips optimistic delete when the source changes after delete starts", async () => {
    const dialog = confirmDeleteDialogState(source, { keys: [objectRow.key], prefixes: [] }, false);
    const latestActiveTab = vi
      .fn<() => ReturnType<typeof activeTab> | undefined>()
      .mockReturnValueOnce(activeTab())
      .mockReturnValue(activeTab({ connectionId: "other-connection" as ConnectionId }));
    const harness = createHarness({ dialog, latestActiveTab });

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
    const dialog = confirmDeleteDialogState(source, { keys: [objectRow.key], prefixes: [] }, false);
    const newerDialog = confirmDeleteDialogState(
      source,
      { keys: [], prefixes: [prefixRow.key] },
      false,
    );
    const harness = createHarness({ dialog });

    harness.setDialog(newerDialog);

    await harness.actions.confirmDelete();

    expect(harness.api.startDelete).toHaveBeenCalledOnce();
    expect(harness.dialog).toBe(newerDialog);
  });
});
