import { describe, expect, it, vi } from "vitest";
import { createHarness } from "./directJumpRunnerTestHelpers.js";

describe("directJumpRunner row results", () => {
  it("opens the row soft-ceiling dialog when direct jump rows reach the configured ceiling", async () => {
    const harness = createHarness({
      isRowSoftCeilingReached: vi.fn<(loadedCount: number, isTruncated: boolean) => boolean>(
        () => true,
      ),
    });

    await harness.run();

    expect(harness.isRowSoftCeilingReached).toHaveBeenCalledWith(1, false);
    expect(harness.openRowSoftCeilingDialog).toHaveBeenCalledWith(1);
    expect(harness.page.status).toBe("Loaded 1 rows; row soft ceiling reached.");
  });
});
