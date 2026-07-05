import { describe, expect, it, vi } from "vitest";
import { createHarness, layout, type SetLayout } from "./layoutActionRunnerTestHelpers.js";

describe("layoutActionRunner transfer drawer actions", () => {
  it("ignores missing layout", async () => {
    const harness = createHarness({ layout: undefined });

    await harness.actions.toggleTransferDrawer();

    expect(harness.api.setLayout).not.toHaveBeenCalled();
    expect(harness.appliedStates).toEqual([]);
  });

  it("toggles transfer drawer state", async () => {
    const harness = createHarness({ layout: layout({ transferDrawerOpen: false }) });

    await harness.actions.toggleTransferDrawer();

    expect(harness.api.setLayout).toHaveBeenCalledWith(
      expect.objectContaining({ transferDrawerOpen: true }),
    );
  });

  it("writes transfer drawer failure status", async () => {
    const harness = createHarness({
      api: {
        setLayout: vi.fn<SetLayout>(async () => {
          throw new Error("State store unavailable.");
        }),
      },
    });

    await harness.actions.toggleTransferDrawer();

    expect(harness.page.status).toBe(
      "Transfer drawer layout update failed: State store unavailable.",
    );
  });
});
