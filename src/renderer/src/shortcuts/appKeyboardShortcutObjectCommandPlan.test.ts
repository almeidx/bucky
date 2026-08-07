/* @vitest-environment happy-dom */
import { describe, expect, it } from "vitest";
import {
  keyEvent,
  makeTab,
  objectRow,
  prefixRow,
  resolveShortcutPlan,
} from "./appKeyboardShortcutCommandPlanTestHelpers.js";

describe("app keyboard shortcut object command plan", () => {
  it("plans object-selection commands behind the shared shortcut gate", () => {
    const selectedTab = makeTab({ selectedKeys: [objectRow.key] });

    expect(
      resolveShortcutPlan({
        activeTab: selectedTab,
        event: keyEvent("Escape"),
        selectedRows: [objectRow],
      }),
    ).toEqual({ commands: [{ command: "clear-selected-rows" }], preventDefault: true });
    expect(
      resolveShortcutPlan({
        activeTab: selectedTab,
        event: keyEvent("Delete"),
        selectedRows: [objectRow],
      }),
    ).toEqual({ commands: [{ command: "request-delete" }], preventDefault: true });
    expect(
      resolveShortcutPlan({
        activeTab: selectedTab,
        event: keyEvent("F2"),
        selectedRows: [objectRow],
      }),
    ).toEqual({ commands: [{ command: "open-single-object-rename" }], preventDefault: true });
    expect(
      resolveShortcutPlan({
        activeTab: selectedTab,
        event: keyEvent("Delete"),
        objectContextHasKeyboardFocus: false,
        selectedRows: [objectRow],
      }),
    ).toEqual({ commands: [], preventDefault: false });
    expect(
      resolveShortcutPlan({
        activeTab: selectedTab,
        event: keyEvent("F2"),
        objectContextHasKeyboardFocus: false,
        selectedRows: [objectRow],
      }),
    ).toEqual({ commands: [], preventDefault: false });
    expect(
      resolveShortcutPlan({
        activeTab: selectedTab,
        event: keyEvent("Escape"),
        objectContextHasKeyboardFocus: false,
        selectedRows: [objectRow],
      }),
    ).toEqual({ commands: [{ command: "clear-selected-rows" }], preventDefault: true });
    expect(
      resolveShortcutPlan({
        activeTab: selectedTab,
        event: keyEvent("F2"),
        selectedRows: [objectRow, { ...objectRow, id: "object:README.md", key: "README.md" }],
      }),
    ).toEqual({ commands: [{ command: "open-single-object-rename" }], preventDefault: true });
    expect(
      resolveShortcutPlan({
        activeTab: selectedTab,
        event: keyEvent("F2"),
        selectedRows: [prefixRow],
      }),
    ).toEqual({ commands: [{ command: "open-single-object-rename" }], preventDefault: true });
    expect(
      resolveShortcutPlan({
        activeTab: selectedTab,
        event: keyEvent("Delete", { target: document.createElement("input") }),
        selectedRows: [objectRow],
      }),
    ).toEqual({ commands: [], preventDefault: false });
  });
});
