/* @vitest-environment happy-dom */
import { describe, expect, it } from "vitest";
import {
  hasActiveObjectSelection,
  isObjectContextKeyboardFocus,
  isTableKeyboardFocus,
  shouldHandleObjectSelectionShortcut,
} from "./appKeyboardShortcutResolution.js";
import {
  shortcutResolutionContext,
  shortcutResolutionTab,
} from "./appKeyboardShortcutResolutionTestHelpers.js";

describe("app keyboard shortcut resolution guards", () => {
  it("gates object selection shortcuts away from editable targets and open surfaces", () => {
    expect(shouldHandleObjectSelectionShortcut(shortcutResolutionContext())).toBe(true);
    expect(
      shouldHandleObjectSelectionShortcut(
        shortcutResolutionContext({ target: document.createElement("input") }),
      ),
    ).toBe(false);
    expect(
      shouldHandleObjectSelectionShortcut(shortcutResolutionContext({ dialogOpen: true })),
    ).toBe(false);
    expect(
      shouldHandleObjectSelectionShortcut(shortcutResolutionContext({ diagnosticsOpen: true })),
    ).toBe(false);
    expect(
      shouldHandleObjectSelectionShortcut(shortcutResolutionContext({ paletteOpen: true })),
    ).toBe(false);
    expect(
      shouldHandleObjectSelectionShortcut(shortcutResolutionContext({ contextMenuOpen: true })),
    ).toBe(false);
    expect(
      shouldHandleObjectSelectionShortcut(
        shortcutResolutionContext({ bucketContextMenuOpen: true }),
      ),
    ).toBe(false);
    expect(
      shouldHandleObjectSelectionShortcut(shortcutResolutionContext({ previewOverlayOpen: true })),
    ).toBe(false);
  });

  it("identifies persisted active object selection", () => {
    expect(hasActiveObjectSelection()).toBe(false);
    expect(hasActiveObjectSelection(shortcutResolutionTab())).toBe(false);
    expect(
      hasActiveObjectSelection(shortcutResolutionTab({ selectedKeys: ["manifest.json"] })),
    ).toBe(true);
    expect(
      hasActiveObjectSelection(shortcutResolutionTab({ selectedRowIds: ["object:manifest.json"] })),
    ).toBe(true);
  });

  it("detects when keyboard focus is inside the object table", () => {
    const table = document.createElement("div");
    const child = document.createElement("button");
    const outside = document.createElement("button");
    table.append(child);

    expect(isTableKeyboardFocus(child, table)).toBe(true);
    expect(isTableKeyboardFocus(outside, table)).toBe(false);
    expect(isTableKeyboardFocus(null, table)).toBe(false);
    expect(isTableKeyboardFocus(child, null)).toBe(false);
  });

  it("scopes object actions to the browser and inspector surfaces", () => {
    const browser = document.createElement("section");
    const inspector = document.createElement("aside");
    const browserButton = document.createElement("button");
    const inspectorButton = document.createElement("button");
    const sidebarButton = document.createElement("button");
    const menuItem = document.createElement("div");
    browser.dataset.objectShortcutScope = "";
    inspector.dataset.objectShortcutScope = "";
    browser.append(browserButton);
    inspector.append(inspectorButton);

    expect(isObjectContextKeyboardFocus(browserButton)).toBe(true);
    expect(isObjectContextKeyboardFocus(inspectorButton)).toBe(true);
    expect(isObjectContextKeyboardFocus(sidebarButton)).toBe(false);
    expect(isObjectContextKeyboardFocus(menuItem)).toBe(false);
    expect(isObjectContextKeyboardFocus(null)).toBe(false);
  });
});
