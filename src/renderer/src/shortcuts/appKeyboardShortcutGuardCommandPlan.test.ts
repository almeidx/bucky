/* @vitest-environment happy-dom */
import { describe, expect, it } from "vitest";
import {
  keyEvent,
  makeTab,
  objectRow,
  resolveShortcutPlan,
} from "./appKeyboardShortcutCommandPlanTestHelpers.js";

describe("app keyboard shortcut guard command plan", () => {
  it("leaves editable control shortcuts alone except for path focus", () => {
    const input = document.createElement("input");
    const textarea = document.createElement("textarea");

    for (const event of [
      keyEvent("c", { ctrlKey: true, target: input }),
      keyEvent("a", { ctrlKey: true, target: input }),
      keyEvent("f", { ctrlKey: true, target: input }),
      keyEvent("i", { ctrlKey: true, target: input }),
      keyEvent("d", { ctrlKey: true, target: input }),
      keyEvent("u", { ctrlKey: true, target: input }),
      keyEvent("w", { ctrlKey: true, target: input }),
      keyEvent("Delete", { target: input }),
      keyEvent("F2", { target: input }),
      keyEvent("c", { ctrlKey: true, target: textarea }),
    ]) {
      expect(resolveShortcutPlan({ event })).toEqual({
        commands: [],
        preventDefault: false,
      });
    }

    expect(resolveShortcutPlan({ event: keyEvent("l", { ctrlKey: true, target: input }) })).toEqual(
      {
        commands: [{ command: "focus-path-input" }],
        preventDefault: true,
      },
    );
  });

  it.each([
    ["bucket context menu", { bucketContextMenuOpen: true }],
    ["context menu", { contextMenuOpen: true }],
    ["diagnostics sheet", { diagnosticsOpen: true }],
    ["dialog", { dialogOpen: true }],
    ["command palette", { paletteOpen: true }],
    ["preview overlay", { previewOverlayOpen: true }],
    ["transient surface element", { transientSurfaceElementOpen: true }],
  ] as const)("blocks every workspace shortcut while the %s is open", (_surface, state) => {
    const activeTab = makeTab({ selectedKeys: [objectRow.key] });
    const events = [
      keyEvent("l", { ctrlKey: true }),
      keyEvent("f", { ctrlKey: true }),
      keyEvent("r", { ctrlKey: true }),
      keyEvent("w", { ctrlKey: true }),
      keyEvent("i", { ctrlKey: true }),
      keyEvent("d", { ctrlKey: true }),
      keyEvent("u", { ctrlKey: true }),
      keyEvent("c", { ctrlKey: true }),
      keyEvent("a", { ctrlKey: true }),
      keyEvent("Escape"),
      keyEvent("Delete"),
      keyEvent("F2"),
      keyEvent(" "),
    ];

    for (const event of events) {
      expect(
        resolveShortcutPlan({
          activeTab,
          event,
          selectedRows: [objectRow],
          visibleRows: [objectRow],
          ...state,
        }),
      ).toEqual({ commands: [], preventDefault: false });
    }

    expect(
      resolveShortcutPlan({
        activeTab,
        event: keyEvent("F5"),
        selectedRows: [objectRow],
        visibleRows: [objectRow],
        ...state,
      }),
    ).toEqual({ commands: [], preventDefault: true });
  });
});
