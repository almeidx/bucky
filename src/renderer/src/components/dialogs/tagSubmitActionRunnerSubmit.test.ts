import { describe, expect, it, vi } from "vitest";
import type { BrowseTabState } from "../../../../shared/types.js";
import {
  activeTab,
  connectionId,
  source,
  tagDialog,
} from "./objectDetailSubmitStateTestHelpers.js";
import { createTagHarness, type StartTagEdit } from "./tagSubmitActionRunnerTestHelpers.js";

describe("tagSubmitActionRunner submissions", () => {
  it("starts tag edits with parsed tags and closes matching dialogs", async () => {
    const harness = createTagHarness({ dialog: tagDialog({ tags: "env=stage\nempty" }) });

    await harness.actions.confirmTags();

    expect(harness.api.startTagEdit).toHaveBeenCalledOnce();
    expect(harness.api.startTagEdit).toHaveBeenCalledWith({
      connectionId,
      bucket: source.bucket,
      key: "docs/report.json",
      tags: { env: "stage", empty: "" },
    });
    expect(harness.dialog).toEqual({ kind: "none" });
  });

  it("submits cleared tag sets as an empty record", async () => {
    const harness = createTagHarness({ dialog: tagDialog({ tags: "" }) });

    await harness.actions.confirmTags();

    expect(harness.api.startTagEdit).toHaveBeenCalledOnce();
    expect(harness.api.startTagEdit).toHaveBeenCalledWith({
      connectionId,
      bucket: source.bucket,
      key: "docs/report.json",
      tags: {},
    });
  });

  it("records active tag edit start failures without closing dialogs", async () => {
    const dialog = tagDialog();
    const harness = createTagHarness({
      api: {
        startTagEdit: vi.fn<StartTagEdit>(async () => {
          throw new Error("Tag queue unavailable.");
        }),
      },
      dialog,
    });

    await harness.actions.confirmTags();

    expect(harness.api.startTagEdit).toHaveBeenCalledOnce();
    expect(harness.dialog).toEqual({
      ...dialog,
      error: "Tag edit start failed: Tag queue unavailable.",
    });
    expect(harness.page.status).toBe("Tag edit start failed: Tag queue unavailable.");
  });

  it("closes stale tag dialogs instead of surfacing rejected start failures", async () => {
    const latestActiveTab = vi
      .fn<() => BrowseTabState | undefined>()
      .mockReturnValueOnce(activeTab())
      .mockReturnValue(activeTab({ bucket: "archive-bucket" }));
    const harness = createTagHarness({
      api: {
        startTagEdit: vi.fn<StartTagEdit>(async () => {
          throw new Error("Tag queue unavailable.");
        }),
      },
      latestActiveTab,
    });

    await harness.actions.confirmTags();

    expect(harness.api.startTagEdit).toHaveBeenCalledOnce();
    expect(latestActiveTab).toHaveBeenCalledTimes(2);
    expect(harness.dialog).toEqual({ kind: "none" });
    expect(harness.page.status).toBe(
      "Tag edit selection changed. Select the object again to edit tags.",
    );
  });
});
