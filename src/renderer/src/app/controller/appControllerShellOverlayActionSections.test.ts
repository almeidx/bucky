import { describe, expect, it } from "vitest";
import { closeCommandPalette, setCommandPaletteQuery } from "../../state/commandPaletteStore.js";
import {
  buildShellDiagnosticsActions,
  buildShellPaletteActions,
  buildShellPreviewActions,
  buildShellUploadHandlers,
} from "./appControllerShellOverlayActionSections.js";
import { createShellActionsInputHarness } from "./appControllerShellActionsTestHelpers.js";

describe("appControllerShellOverlayActionSections", () => {
  it("maps diagnostics actions", () => {
    const { input, refs } = createShellActionsInputHarness();

    const actions = buildShellDiagnosticsActions(input);

    expect(actions.onSetOpen).toBe(refs.setDiagnosticsOpen);
    expect(actions.onVerboseLoggingChange).toBe(refs.setVerboseLogging);
  });

  it("maps palette actions", () => {
    const { input, refs } = createShellActionsInputHarness();

    const actions = buildShellPaletteActions(input);

    expect(actions.setQuery).toBe(setCommandPaletteQuery);
    expect(actions.onClose).toBe(closeCommandPalette);
    expect(actions.onAction).toBe(refs.runPaletteAction);
  });

  it("maps preview actions", () => {
    const { input, refs } = createShellActionsInputHarness();

    const actions = buildShellPreviewActions(input);

    expect(actions.onCancel).toBe(refs.cancelPreview);
    expect(actions.onClose).toBe(refs.closePreviewOverlay);
    expect(actions.requestDownload).toBe(refs.requestDownload);
  });

  it("maps upload handlers", () => {
    const { input, refs } = createShellActionsInputHarness();

    const actions = buildShellUploadHandlers(input);

    expect(actions.onDragLeave).toBe(refs.handleUploadDragLeave);
    expect(actions.onDragOver).toBe(refs.handleUploadDragOver);
    expect(actions.onDrop).toBe(refs.handleUploadDrop);
  });
});
