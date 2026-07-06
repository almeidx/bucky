import { describe, expect, it } from "vitest";
import {
  buildShellContextMenuActions,
  buildShellDiagnosticsActions,
  buildShellDialogActions,
  buildShellPaletteActions,
  buildShellPreviewActions,
  buildShellUploadHandlers,
  buildShellWorkspaceActions,
} from "./appControllerShellActionSections.js";
import { buildShellContextMenuActions as buildShellContextMenuActionsSource } from "./appControllerShellContextMenuActionSection.js";
import { buildShellDialogActions as buildShellDialogActionsSource } from "./appControllerShellDialogActionSection.js";
import {
  buildShellDiagnosticsActions as buildShellDiagnosticsActionsSource,
  buildShellPaletteActions as buildShellPaletteActionsSource,
  buildShellPreviewActions as buildShellPreviewActionsSource,
  buildShellUploadHandlers as buildShellUploadHandlersSource,
} from "./appControllerShellOverlayActionSections.js";
import { buildShellWorkspaceActions as buildShellWorkspaceActionsSource } from "./appControllerShellWorkspaceActionSection.js";

describe("appControllerShellActionSections barrel", () => {
  it("re-exports shell action section builders", () => {
    expect(buildShellContextMenuActions).toBe(buildShellContextMenuActionsSource);
    expect(buildShellDialogActions).toBe(buildShellDialogActionsSource);
    expect(buildShellDiagnosticsActions).toBe(buildShellDiagnosticsActionsSource);
    expect(buildShellPaletteActions).toBe(buildShellPaletteActionsSource);
    expect(buildShellPreviewActions).toBe(buildShellPreviewActionsSource);
    expect(buildShellUploadHandlers).toBe(buildShellUploadHandlersSource);
    expect(buildShellWorkspaceActions).toBe(buildShellWorkspaceActionsSource);
  });
});
