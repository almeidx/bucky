import { describe, expect, it } from "vitest";
import { setDialog } from "../../state/dialogStore.js";
import { dismissWarning } from "../../state/transferActivityStore.js";
import { buildAppControllerShellActions } from "./appControllerShellActions.js";
import { createShellActionsInputHarness } from "./appControllerShellActionsTestHelpers.js";

describe("appControllerShellActions", () => {
  it("composes shell action sections with shared store-backed actions", () => {
    const { input, refs } = createShellActionsInputHarness();

    const actions = buildAppControllerShellActions(input);

    expect(actions.contextMenus.runContextMenuAction).toBe(refs.runContextMenuAction);
    expect(actions.dialogs.confirmLoadAll).toBe(refs.confirmLoadAll);
    expect(actions.diagnostics.onSetOpen).toBe(refs.setDiagnosticsOpen);
    expect(actions.palette.onAction).toBe(refs.runPaletteAction);
    expect(actions.preview.onClose).toBe(refs.closePreviewOverlay);
    expect(actions.sidebar).toBe(refs.sidebarActions);
    expect(actions.uploadHandlers.onDrop).toBe(refs.handleUploadDrop);
    expect(actions.workspace.browser).toBe(refs.browserPanelActions);
    expect(actions.setDialog).toBe(setDialog);
    expect(actions.warnings.onDismiss).toBe(dismissWarning);
  });
});
