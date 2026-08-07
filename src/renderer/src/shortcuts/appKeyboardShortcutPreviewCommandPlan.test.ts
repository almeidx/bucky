/* @vitest-environment happy-dom */
import { describe, expect, it } from "vitest";
import {
  keyEvent,
  makeTab,
  objectRow,
  prefixRow,
  resolveShortcutPlan,
} from "./appKeyboardShortcutCommandPlanTestHelpers.js";

describe("app keyboard shortcut preview command plan", () => {
  it("plans preview commands and preserves preventDefault without a previewable row", () => {
    expect(
      resolveShortcutPlan({
        activeTab: makeTab({ selectedKeys: [prefixRow.key] }),
        event: keyEvent(" "),
        selectedRows: [prefixRow],
        tableHasKeyboardFocus: true,
        visibleRows: [prefixRow, objectRow],
        keyboardRowIndex: 1,
      }),
    ).toEqual({
      commands: [{ command: "preview-object", key: objectRow.key }],
      preventDefault: true,
    });
    expect(
      resolveShortcutPlan({
        activeTab: makeTab({ selectedKeys: [prefixRow.key] }),
        event: keyEvent("Spacebar"),
        selectedRows: [],
        tableHasKeyboardFocus: false,
        visibleRows: [],
      }),
    ).toEqual({ commands: [], preventDefault: true });
    expect(
      resolveShortcutPlan({
        activeTab: makeTab({ selectedKeys: [objectRow.key] }),
        event: keyEvent(" ", { target: document.createElement("input") }),
        selectedRows: [objectRow],
        tableHasKeyboardFocus: true,
        visibleRows: [objectRow],
      }),
    ).toEqual({ commands: [], preventDefault: false });
    expect(
      resolveShortcutPlan({
        activeTab: makeTab({ selectedKeys: [objectRow.key] }),
        event: keyEvent(" "),
        previewOverlayOpen: true,
        selectedRows: [objectRow],
        tableHasKeyboardFocus: true,
        visibleRows: [objectRow],
      }),
    ).toEqual({ commands: [], preventDefault: false });
  });
});
