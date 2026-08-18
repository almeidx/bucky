/* @vitest-environment happy-dom */
import { describe, expect, it } from "vitest";
import {
  keyEvent,
  makeTab,
  resolveShortcutPlan,
} from "./appKeyboardShortcutCommandPlanTestHelpers.js";

describe("app keyboard shortcut accelerator command plan", () => {
  it("plans plain F5 refresh with or without an active tab", () => {
    const activeTab = makeTab();

    expect(resolveShortcutPlan({ activeTab, event: keyEvent("F5") })).toEqual({
      commands: [{ command: "refresh-prefix", tab: activeTab }],
      preventDefault: true,
    });
    expect(resolveShortcutPlan({ event: keyEvent("F5") })).toEqual({
      commands: [],
      preventDefault: true,
    });
  });

  it("keeps F5 refresh focused in editable controls and leaves modified F5 alone", () => {
    const activeTab = makeTab();
    const input = document.createElement("input");

    expect(resolveShortcutPlan({ activeTab, event: keyEvent("F5", { target: input }) })).toEqual({
      commands: [{ command: "refresh-prefix", tab: activeTab }],
      preventDefault: true,
    });
    for (const modifier of ["altKey", "ctrlKey", "metaKey", "shiftKey"] as const) {
      expect(
        resolveShortcutPlan({
          activeTab,
          event: keyEvent("F5", { [modifier]: true }),
        }),
      ).toEqual({ commands: [], preventDefault: false });
    }
  });

  it("plans standard control and meta accelerators with their payloads", () => {
    const activeTab = makeTab();

    expect(resolveShortcutPlan({ activeTab, event: keyEvent("l", { ctrlKey: true }) })).toEqual({
      commands: [{ command: "focus-path-input" }],
      preventDefault: true,
    });
    expect(resolveShortcutPlan({ event: keyEvent("L", { ctrlKey: true }) })).toEqual({
      commands: [{ command: "focus-path-input" }],
      preventDefault: true,
    });
    expect(resolveShortcutPlan({ activeTab, event: keyEvent("f", { metaKey: true }) })).toEqual({
      commands: [{ command: "focus-filter-input" }],
      preventDefault: true,
    });
    expect(resolveShortcutPlan({ activeTab, event: keyEvent("r", { ctrlKey: true }) })).toEqual({
      commands: [{ command: "refresh-prefix", tab: activeTab }],
      preventDefault: true,
    });
    expect(resolveShortcutPlan({ event: keyEvent("r", { ctrlKey: true }) })).toEqual({
      commands: [],
      preventDefault: true,
    });
    expect(resolveShortcutPlan({ event: keyEvent("w", { ctrlKey: true }) })).toEqual({
      commands: [{ command: "close-active-tab" }],
      preventDefault: true,
    });
    expect(resolveShortcutPlan({ event: keyEvent("i", { ctrlKey: true }) })).toEqual({
      commands: [{ command: "toggle-inspector" }],
      preventDefault: true,
    });
    expect(resolveShortcutPlan({ event: keyEvent("d", { ctrlKey: true }) })).toEqual({
      commands: [{ command: "request-download" }],
      preventDefault: true,
    });
    expect(resolveShortcutPlan({ event: keyEvent("u", { metaKey: true }) })).toEqual({
      commands: [{ command: "request-upload" }],
      preventDefault: true,
    });
    expect(resolveShortcutPlan({ event: keyEvent("c", { ctrlKey: true }) })).toEqual({
      commands: [{ command: "copy-selection", kind: "key" }],
      preventDefault: true,
    });
    expect(
      resolveShortcutPlan({ event: keyEvent("c", { ctrlKey: true, shiftKey: true }) }),
    ).toEqual({
      commands: [{ command: "copy-selection", kind: "uri" }],
      preventDefault: true,
    });
    expect(resolveShortcutPlan({ event: keyEvent("a", { ctrlKey: true }) })).toEqual({
      commands: [{ command: "select-all-loaded" }],
      preventDefault: true,
    });
    for (const key of ["d", "u", "c", "a"]) {
      expect(
        resolveShortcutPlan({
          event: keyEvent(key, { ctrlKey: true }),
          objectContextHasKeyboardFocus: false,
        }),
      ).toEqual({
        commands: [],
        preventDefault: false,
      });
    }
    expect(resolveShortcutPlan({ event: keyEvent("x", { ctrlKey: true }) })).toEqual({
      commands: [],
      preventDefault: false,
    });
  });
});
