import { describe, expect, it } from "vitest";
import {
  diagnosticsLayoutFailureStatus,
  diagnosticsLayoutPatch,
  inspectorLayoutFailureStatus,
  inspectorLayoutPatch,
  toggledTransferDrawerLayout,
  transferDrawerLayoutFailureStatus,
  type LayoutState,
} from "./layoutState.js";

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

  it("builds diagnostics patches whenever layout state is available", () => {
    expect(diagnosticsLayoutPatch(undefined, true)).toBeUndefined();
    expect(diagnosticsLayoutPatch(layout({ diagnosticsOpen: false }), true)).toEqual({
      diagnosticsOpen: true,
      inspectorOpen: true,
      transferDrawerOpen: false,
    });
    expect(diagnosticsLayoutPatch(layout({ diagnosticsOpen: true }), true)).toEqual({
      diagnosticsOpen: true,
      inspectorOpen: true,
      transferDrawerOpen: false,
    });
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

function layout(overrides: Partial<LayoutState> = {}): LayoutState {
  return {
    diagnosticsOpen: false,
    inspectorOpen: true,
    transferDrawerOpen: false,
    ...overrides,
  };
}
