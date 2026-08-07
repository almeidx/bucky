import { describe, expect, it, vi } from "vitest";
import {
  appState,
  createHarness,
  layout,
  type SetLayout,
} from "./layoutActionRunnerTestHelpers.js";

describe("layoutActionRunner inspector actions", () => {
  it("ignores unchanged inspector updates", async () => {
    const harness = createHarness({ layout: layout({ inspectorOpen: false }) });

    await harness.actions.setInspectorOpen(false);

    expect(harness.api.setLayout).not.toHaveBeenCalled();
    expect(harness.appliedStates).toEqual([]);
  });

  it("persists inspector updates and applies returned app state", async () => {
    const next = appState(layout({ inspectorOpen: false }));
    const restoreFocus = vi.fn<() => void>();
    const harness = createHarness({
      api: { setLayout: vi.fn<SetLayout>(async () => next) },
      captureInspectorFocusHandoff: () => restoreFocus,
    });

    await harness.actions.setInspectorOpen(false);

    expect(harness.api.setLayout).toHaveBeenCalledWith({
      diagnosticsOpen: false,
      inspectorOpen: false,
      transferDrawerOpen: false,
    });
    expect(harness.appliedStates).toEqual([next]);
    expect(harness.page.status).toBe("Ready.");
    expect(restoreFocus).toHaveBeenCalledOnce();
  });

  it("toggles inspector state", async () => {
    const harness = createHarness({ layout: layout({ inspectorOpen: true }) });

    await harness.actions.toggleInspector();

    expect(harness.api.setLayout).toHaveBeenCalledWith(
      expect.objectContaining({ inspectorOpen: false }),
    );
  });

  it("writes inspector failure status without applying returned state", async () => {
    const restoreFocus = vi.fn<() => void>();
    const harness = createHarness({
      api: {
        setLayout: vi.fn<SetLayout>(async () => {
          throw new Error("State store unavailable.");
        }),
      },
      captureInspectorFocusHandoff: () => restoreFocus,
    });

    await harness.actions.setInspectorOpen(false);

    expect(harness.appliedStates).toEqual([]);
    expect(harness.page.status).toBe("Inspector layout update failed: State store unavailable.");
    expect(restoreFocus).not.toHaveBeenCalled();
  });

  it("does not capture a focus handoff while opening the inspector", async () => {
    const captureFocus = vi.fn<() => (() => void) | undefined>();
    const harness = createHarness({
      captureInspectorFocusHandoff: captureFocus,
      layout: layout({ inspectorOpen: false }),
    });

    await harness.actions.setInspectorOpen(true);

    expect(captureFocus).not.toHaveBeenCalled();
  });
});
