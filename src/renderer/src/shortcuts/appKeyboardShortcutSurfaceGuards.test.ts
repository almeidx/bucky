/* @vitest-environment happy-dom */
import { afterEach, describe, expect, it } from "vitest";
import {
  hasOpenAppTransientSurfaceElement,
  isAppTransientSurfaceOpen,
  type AppTransientSurfaceState,
} from "./appKeyboardShortcutSurfaceGuards.js";

const NO_TRANSIENT_SURFACES: AppTransientSurfaceState = {
  bucketContextMenuOpen: false,
  contextMenuOpen: false,
  diagnosticsOpen: false,
  dialogOpen: false,
  paletteOpen: false,
  previewOverlayOpen: false,
};

describe("app keyboard shortcut surface guards", () => {
  afterEach(() => document.body.replaceChildren());

  it.each([
    "bucketContextMenuOpen",
    "contextMenuOpen",
    "diagnosticsOpen",
    "dialogOpen",
    "paletteOpen",
    "previewOverlayOpen",
  ] as const)("recognizes the tracked %s surface", (surface) => {
    expect(isAppTransientSurfaceOpen({ ...NO_TRANSIENT_SURFACES, [surface]: true })).toBe(true);
  });

  it("recognizes open Base modal and menu elements without treating closed surfaces as active", () => {
    for (const slot of [
      "alert-dialog-content",
      "context-menu-content",
      "dialog-content",
      "dropdown-menu-content",
      "sheet-content",
    ]) {
      const surface = document.createElement("div");
      surface.dataset.slot = slot;
      surface.dataset.open = "";
      document.body.append(surface);

      expect(hasOpenAppTransientSurfaceElement(document)).toBe(true);

      surface.remove();
    }

    const closedDialog = document.createElement("div");
    closedDialog.dataset.slot = "dialog-content";
    closedDialog.dataset.closed = "";
    document.body.append(closedDialog);

    expect(hasOpenAppTransientSurfaceElement(document)).toBe(false);
    expect(isAppTransientSurfaceOpen(NO_TRANSIENT_SURFACES)).toBe(false);
  });
});
