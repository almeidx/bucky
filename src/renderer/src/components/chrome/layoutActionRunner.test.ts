import { describe, expect, it, vi } from "vitest";
import type { LayoutActions } from "./layoutActionRunner.js";
import { appState, createHarness, layout, type SetLayout } from "./layoutActionRunnerHarness.js";
import {
  diagnosticsLayoutFailureStatus,
  diagnosticsLayoutPatch,
  inspectorLayoutFailureStatus,
  inspectorLayoutPatch,
  toggledTransferDrawerLayout,
  transferDrawerLayoutFailureStatus,
} from "./layoutState.js";

type RunLayoutAction = (actions: LayoutActions) => Promise<void>;

describe("layoutActionRunner", () => {
  it.each<[string, Parameters<typeof createHarness>[0], RunLayoutAction]>([
    [
      "unchanged inspector updates",
      { layout: layout({ inspectorOpen: false }) },
      async (actions) => actions.setInspectorOpen(false),
    ],
    ["a missing layout", { layout: undefined }, async (actions) => actions.toggleTransferDrawer()],
  ])("ignores %s", async (_case, options, run) => {
    const harness = createHarness(options);

    await run(harness.actions);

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

  it("does not capture a focus handoff while opening the inspector", async () => {
    const captureFocus = vi.fn<() => (() => void) | undefined>();
    const harness = createHarness({
      captureInspectorFocusHandoff: captureFocus,
      layout: layout({ inspectorOpen: false }),
    });

    await harness.actions.setInspectorOpen(true);

    expect(captureFocus).not.toHaveBeenCalled();
  });

  it("suppresses diagnostics updates when the requested state is already current", async () => {
    const harness = createHarness({ layout: layout({ diagnosticsOpen: true }) });

    await harness.actions.setDiagnosticsOpen(true);

    expect(harness.api.setLayout).not.toHaveBeenCalled();
  });

  it("serializes diagnostics persistence while a write is pending", async () => {
    const persistence = Promise.withResolvers<ReturnType<typeof appState>>();
    const harness = createHarness({
      api: { setLayout: vi.fn<SetLayout>(() => persistence.promise) },
      layout: layout({ diagnosticsOpen: false }),
    });

    const first = harness.actions.setDiagnosticsOpen(true);
    const duplicate = harness.actions.setDiagnosticsOpen(true);

    expect(harness.api.setLayout).toHaveBeenCalledOnce();
    persistence.resolve(appState(layout({ diagnosticsOpen: true })));
    await Promise.all([first, duplicate]);
    expect(harness.appliedStates).toHaveLength(1);
  });

  it.each<
    [string, Partial<Record<"inspectorOpen" | "transferDrawerOpen", boolean>>, RunLayoutAction]
  >([
    ["inspector", { inspectorOpen: false }, async (actions) => actions.toggleInspector()],
    [
      "transfer drawer",
      { transferDrawerOpen: true },
      async (actions) => actions.toggleTransferDrawer(),
    ],
  ])("toggles %s state", async (_target, expected, run) => {
    const harness = createHarness({ layout: layout({ inspectorOpen: true }) });

    await run(harness.actions);

    expect(harness.api.setLayout).toHaveBeenCalledWith(expect.objectContaining(expected));
  });

  it.each<[string, unknown, RunLayoutAction, string]>([
    [
      "inspector",
      new Error("State store unavailable."),
      async (actions) => actions.setInspectorOpen(false),
      "Inspector layout update failed: State store unavailable.",
    ],
    [
      "diagnostics",
      "Permission denied.",
      async (actions) => {
        await actions.setDiagnosticsOpen(true);
      },
      "Open diagnostics failed: Permission denied.",
    ],
    [
      "transfer drawer",
      new Error("State store unavailable."),
      async (actions) => actions.toggleTransferDrawer(),
      "Transfer drawer layout update failed: State store unavailable.",
    ],
  ])(
    "writes %s failure status without applying returned state",
    async (_action, rejection, run, status) => {
      const restoreFocus = vi.fn<() => void>();
      const harness = createHarness({
        api: {
          setLayout: vi.fn<SetLayout>(async () => {
            throw rejection;
          }),
        },
        captureInspectorFocusHandoff: () => restoreFocus,
      });

      await run(harness.actions);

      expect(harness.appliedStates).toEqual([]);
      expect(harness.page.status).toBe(status);
      expect(restoreFocus).not.toHaveBeenCalled();
    },
  );
});

describe("layoutState", () => {
  it("builds inspector patches only when the value changes", () => {
    expect(inspectorLayoutPatch(undefined, false)).toBeUndefined();
    expect(inspectorLayoutPatch(layout({ inspectorOpen: false }), false)).toBeUndefined();
    expect(inspectorLayoutPatch(layout({ inspectorOpen: true }), false)).toEqual({
      diagnosticsOpen: false,
      inspectorOpen: false,
      transferDrawerOpen: false,
    });
  });

  it("builds diagnostics patches only when the value changes", () => {
    expect(diagnosticsLayoutPatch(undefined, true)).toBeUndefined();
    expect(diagnosticsLayoutPatch(layout({ diagnosticsOpen: false }), true)).toEqual({
      diagnosticsOpen: true,
      inspectorOpen: true,
      transferDrawerOpen: false,
    });
    expect(diagnosticsLayoutPatch(layout({ diagnosticsOpen: true }), true)).toBeUndefined();
  });

  it("toggles transfer drawer state", () => {
    expect(toggledTransferDrawerLayout(undefined)).toBeUndefined();
    expect(toggledTransferDrawerLayout(layout({ transferDrawerOpen: false }))).toEqual({
      diagnosticsOpen: false,
      inspectorOpen: true,
      transferDrawerOpen: true,
    });
    expect(toggledTransferDrawerLayout(layout({ transferDrawerOpen: true }))).toEqual({
      diagnosticsOpen: false,
      inspectorOpen: true,
      transferDrawerOpen: false,
    });
  });

  it("builds layout failure status copy", () => {
    expect(inspectorLayoutFailureStatus(new Error("State store unavailable."))).toBe(
      "Inspector layout update failed: State store unavailable.",
    );
    expect(diagnosticsLayoutFailureStatus(true, "Permission denied.")).toBe(
      "Open diagnostics failed: Permission denied.",
    );
    expect(diagnosticsLayoutFailureStatus(false, "Permission denied.")).toBe(
      "Close diagnostics failed: Permission denied.",
    );
    expect(transferDrawerLayoutFailureStatus(new Error("State store unavailable."))).toBe(
      "Transfer drawer layout update failed: State store unavailable.",
    );
  });
});
