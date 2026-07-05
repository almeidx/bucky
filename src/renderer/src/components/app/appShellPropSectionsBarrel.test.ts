import { describe, expect, it } from "vitest";
import {
  buildAppShellDialogProps,
  buildAppShellOverlayProps,
  buildAppShellPaletteActions,
  buildAppShellSidebarProps,
  buildAppShellWorkspaceProps,
} from "./appShellPropSections.js";
import { buildAppShellDialogProps as buildAppShellDialogPropsSource } from "./appShellDialogPropSection.js";
import { buildAppShellOverlayProps as buildAppShellOverlayPropsSource } from "./appShellOverlayPropSection.js";
import { buildAppShellPaletteActions as buildAppShellPaletteActionsSource } from "./appShellPalettePropSection.js";
import { buildAppShellSidebarProps as buildAppShellSidebarPropsSource } from "./appShellSidebarPropSection.js";
import { buildAppShellWorkspaceProps as buildAppShellWorkspacePropsSource } from "./appShellWorkspacePropSection.js";

describe("app shell prop sections barrel", () => {
  it("preserves the legacy app shell section builder export path", () => {
    expect(buildAppShellDialogProps).toBe(buildAppShellDialogPropsSource);
    expect(buildAppShellOverlayProps).toBe(buildAppShellOverlayPropsSource);
    expect(buildAppShellPaletteActions).toBe(buildAppShellPaletteActionsSource);
    expect(buildAppShellSidebarProps).toBe(buildAppShellSidebarPropsSource);
    expect(buildAppShellWorkspaceProps).toBe(buildAppShellWorkspacePropsSource);
  });
});
