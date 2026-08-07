/* @vitest-environment happy-dom */
import { describe, expect, it } from "vitest";
import { resolvePreviewShortcut } from "./appKeyboardShortcutResolution.js";
import {
  shortcutResolutionKeyboardRow,
  shortcutResolutionObjectRow,
  shortcutResolutionPrefixRow,
  shortcutResolutionTab,
} from "./appKeyboardShortcutResolutionTestHelpers.js";

describe("app keyboard shortcut preview resolution", () => {
  it("uses a selected previewable row before the keyboard row", () => {
    expect(
      resolvePreviewShortcut({
        activeTab: shortcutResolutionTab({ selectedKeys: [shortcutResolutionObjectRow.key] }),
        keyboardRowIndex: 1,
        selectedRows: [shortcutResolutionObjectRow],
        tableHasKeyboardFocus: true,
        visibleRows: [shortcutResolutionPrefixRow, shortcutResolutionKeyboardRow],
      }),
    ).toEqual({ preventDefault: true, row: shortcutResolutionObjectRow });
  });

  it("falls back from a selected prefix to the focused table row", () => {
    expect(
      resolvePreviewShortcut({
        activeTab: shortcutResolutionTab({ selectedKeys: [shortcutResolutionPrefixRow.key] }),
        keyboardRowIndex: 1,
        selectedRows: [shortcutResolutionPrefixRow],
        tableHasKeyboardFocus: true,
        visibleRows: [shortcutResolutionPrefixRow, shortcutResolutionKeyboardRow],
      }),
    ).toEqual({ preventDefault: true, row: shortcutResolutionKeyboardRow });
  });

  it("uses the first visible row when the table has focus and no keyboard index", () => {
    expect(
      resolvePreviewShortcut({
        activeTab: shortcutResolutionTab(),
        selectedRows: [],
        tableHasKeyboardFocus: true,
        visibleRows: [shortcutResolutionObjectRow, shortcutResolutionKeyboardRow],
      }),
    ).toEqual({ preventDefault: true, row: shortcutResolutionObjectRow });
  });

  it("prevents default for table focus even when the resolved row is not previewable", () => {
    expect(
      resolvePreviewShortcut({
        activeTab: shortcutResolutionTab(),
        selectedRows: [shortcutResolutionPrefixRow],
        tableHasKeyboardFocus: true,
        visibleRows: [shortcutResolutionPrefixRow],
      }),
    ).toEqual({ preventDefault: true });
  });

  it("leaves Space alone when there is no selected row or table focus", () => {
    expect(
      resolvePreviewShortcut({
        activeTab: shortcutResolutionTab(),
        keyboardRowIndex: 0,
        selectedRows: [],
        tableHasKeyboardFocus: false,
        visibleRows: [shortcutResolutionObjectRow],
      }),
    ).toEqual({ preventDefault: false });
  });

  it("prevents default for active selection even when no preview row resolves", () => {
    expect(
      resolvePreviewShortcut({
        activeTab: shortcutResolutionTab({ selectedKeys: [shortcutResolutionPrefixRow.key] }),
        selectedRows: [],
        tableHasKeyboardFocus: false,
        visibleRows: [],
      }),
    ).toEqual({ preventDefault: true });
  });
});
