import { describe, expect, it, vi } from "vitest";
import { createHarness, layout, type SetLayout } from "./layoutActionRunnerTestHelpers.js";

describe("layoutActionRunner diagnostics actions", () => {
  it("persists diagnostics updates without same-value suppression", async () => {
    const harness = createHarness({ layout: layout({ diagnosticsOpen: true }) });

    await harness.actions.setDiagnosticsOpen(true);

    expect(harness.api.setLayout).toHaveBeenCalledWith({
      diagnosticsOpen: true,
      inspectorOpen: true,
      transferDrawerOpen: false,
    });
  });

  it("writes diagnostics failure status", async () => {
    const harness = createHarness({
      api: {
        setLayout: vi.fn<SetLayout>(async () => {
          throw "Permission denied.";
        }),
      },
    });

    await harness.actions.setDiagnosticsOpen(true);

    expect(harness.page.status).toBe("Open diagnostics failed: Permission denied.");
  });
});
