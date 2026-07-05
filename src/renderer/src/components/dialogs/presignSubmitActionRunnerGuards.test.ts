import { describe, expect, it, vi } from "vitest";
import type { BrowseTabState, ConnectionId } from "../../../../shared/types.js";
import { activeTab, presignResult } from "./objectDetailSubmitStateTestHelpers.js";
import { createPresignHarness, type Presign } from "./presignSubmitActionRunnerTestHelpers.js";

describe("presignSubmitActionRunner guards", () => {
  it("ignores non-presign dialogs", async () => {
    const harness = createPresignHarness({ dialog: { kind: "none" } });

    await harness.actions.confirmPresign();

    expect(harness.api.presign).not.toHaveBeenCalled();
    expect(harness.setDialog).not.toHaveBeenCalled();
    expect(harness.setObjectPage).not.toHaveBeenCalled();
    expect(harness.dialog).toEqual({ kind: "none" });
  });

  it("closes stale presign dialogs before generating URLs", async () => {
    const harness = createPresignHarness({
      latestActiveTab: () => activeTab({ prefix: "archive/" }),
    });

    await harness.actions.confirmPresign();

    expect(harness.api.presign).not.toHaveBeenCalled();
    expect(harness.dialog).toEqual({ kind: "none" });
    expect(harness.page.status).toBe(
      "Presign selection changed. Select the object again to create a presigned URL.",
    );
  });

  it("closes stale presign dialogs instead of applying late results", async () => {
    const latestActiveTab = vi
      .fn<() => BrowseTabState | undefined>()
      .mockReturnValueOnce(activeTab())
      .mockReturnValue(activeTab({ connectionId: "other-connection" as ConnectionId }));
    const harness = createPresignHarness({
      api: { presign: vi.fn<Presign>(async () => presignResult()) },
      latestActiveTab,
    });

    await harness.actions.confirmPresign();

    expect(harness.api.presign).toHaveBeenCalledOnce();
    expect(latestActiveTab).toHaveBeenCalledTimes(2);
    expect(harness.dialog).toEqual({ kind: "none" });
    expect(harness.page.status).toBe(
      "Presign selection changed. Select the object again to create a presigned URL.",
    );
  });
});
