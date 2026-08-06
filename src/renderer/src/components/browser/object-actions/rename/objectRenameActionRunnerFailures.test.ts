import { describe, expect, it, vi } from "vitest";
import type { BrowseTabState, ConnectionId } from "../../../../../../shared/types.js";
import {
  activeTab,
  createHarness,
  renameDialog,
  type StartRename,
} from "./objectRenameActionRunnerTestHelpers.js";

describe("objectRenameActionRunner failures", () => {
  it("records active rename start failures without closing the dialog", async () => {
    const dialog = renameDialog();
    const harness = createHarness({
      api: {
        startRename: vi.fn<StartRename>(async () => {
          throw new Error("Queue unavailable.");
        }),
      },
      dialog,
    });

    await harness.actions.confirmRename();

    expect(harness.applyOptimisticSingleObjectRename).not.toHaveBeenCalled();
    expect(harness.dialog).toEqual({
      ...dialog,
      error: "Rename start failed: Queue unavailable.",
    });
    expect(harness.page.status).toBe("Rename start failed: Queue unavailable.");
  });

  it("closes stale dialogs instead of surfacing failures after start requests reject", async () => {
    const dialog = renameDialog();
    const latestActiveTab = vi
      .fn<() => BrowseTabState | undefined>()
      .mockReturnValueOnce(activeTab())
      .mockReturnValue(activeTab({ connectionId: "other-connection" as ConnectionId }));
    const harness = createHarness({
      api: {
        startRename: vi.fn<StartRename>(async () => {
          throw new Error("Queue unavailable.");
        }),
      },
      dialog,
      latestActiveTab,
    });

    await harness.actions.confirmRename();

    expect(harness.applyOptimisticSingleObjectRename).not.toHaveBeenCalled();
    expect(latestActiveTab).toHaveBeenCalledTimes(2);
    expect(harness.dialog).toEqual({ kind: "none" });
    expect(harness.page.status).toBe(
      "Rename selection changed. Select the items again to rename or move.",
    );
  });
});
