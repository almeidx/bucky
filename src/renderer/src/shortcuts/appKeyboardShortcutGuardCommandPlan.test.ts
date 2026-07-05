/* @vitest-environment jsdom */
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

  it("blocks object-selection commands while transient surfaces are open", () => {
    expect(
      resolveShortcutPlan({
        activeTab: makeTab({ selectedKeys: [objectRow.key] }),
        event: keyEvent("Escape"),
        previewOverlayOpen: true,
        selectedRows: [objectRow],
      }),
    ).toEqual({ commands: [], preventDefault: false });
    expect(
      resolveShortcutPlan({
        event: keyEvent("f", { ctrlKey: true }),
        paletteOpen: true,
      }),
    ).toEqual({ commands: [], preventDefault: false });
    expect(
      resolveShortcutPlan({
        event: keyEvent("w", { ctrlKey: true }),
        paletteOpen: true,
      }),
    ).toEqual({ commands: [{ command: "close-active-tab" }], preventDefault: true });
  });
});
