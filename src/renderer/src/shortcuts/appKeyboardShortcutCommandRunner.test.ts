/* @vitest-environment happy-dom */
import { describe, expect, it, vi } from "vitest";
import type { CopySelectionKind } from "./appKeyboardShortcutCommandTypes.js";
import {
  createAppKeyboardShortcutCommandRunner,
  runAppKeyboardShortcutCommand,
} from "./appKeyboardShortcutCommandRunner.js";
import { makeTab } from "./appKeyboardShortcutCommandPlanTestHelpers.js";

type RunnerActions = Parameters<typeof runAppKeyboardShortcutCommand>[1];

describe("app keyboard shortcut command runner", () => {
  it("dispatches simple commands to their matching actions", () => {
    const actions = runnerActions();
    const runCommand = createAppKeyboardShortcutCommandRunner(actions);

    runCommand({ command: "clear-selected-rows" });
    runCommand({ command: "request-delete" });
    runCommand({ command: "open-single-object-rename" });
    runCommand({ command: "focus-path-input" });
    runCommand({ command: "focus-filter-input" });
    runCommand({ command: "close-active-tab" });
    runCommand({ command: "toggle-inspector" });
    runCommand({ command: "request-download" });
    runCommand({ command: "request-upload" });
    runCommand({ command: "select-all-loaded" });

    expect(actions.clearSelectedRows).toHaveBeenCalledOnce();
    expect(actions.requestDelete).toHaveBeenCalledOnce();
    expect(actions.openSingleObjectRename).toHaveBeenCalledOnce();
    expect(actions.focusPathInput).toHaveBeenCalledOnce();
    expect(actions.focusFilterInput).toHaveBeenCalledOnce();
    expect(actions.closeActiveTab).toHaveBeenCalledOnce();
    expect(actions.toggleInspector).toHaveBeenCalledOnce();
    expect(actions.requestDownload).toHaveBeenCalledOnce();
    expect(actions.requestUpload).toHaveBeenCalledOnce();
    expect(actions.selectAllLoaded).toHaveBeenCalledOnce();
  });

  it("passes command payloads through unchanged", () => {
    const actions = runnerActions();
    const tab = makeTab();

    runAppKeyboardShortcutCommand({ command: "preview-object", key: "manifest.json" }, actions);
    runAppKeyboardShortcutCommand({ command: "refresh-prefix", tab }, actions);
    runAppKeyboardShortcutCommand({ command: "copy-selection", kind: "uri" }, actions);

    expect(actions.previewObject).toHaveBeenCalledWith("manifest.json");
    expect(actions.refreshPrefix).toHaveBeenCalledWith(tab);
    expect(actions.copySelection).toHaveBeenCalledWith("uri");
  });
});

function runnerActions(): RunnerActions {
  return {
    clearSelectedRows: vi.fn<() => void>(),
    closeActiveTab: vi.fn<() => void>(),
    copySelection: vi.fn<(kind: CopySelectionKind) => void>(),
    focusFilterInput: vi.fn<() => void>(),
    focusPathInput: vi.fn<() => void>(),
    openSingleObjectRename: vi.fn<() => void>(),
    previewObject: vi.fn<(key: string) => void>(),
    refreshPrefix: vi.fn<RunnerActions["refreshPrefix"]>(),
    requestDelete: vi.fn<() => void>(),
    requestDownload: vi.fn<() => void>(),
    requestUpload: vi.fn<() => void>(),
    selectAllLoaded: vi.fn<() => void>(),
    toggleInspector: vi.fn<() => void>(),
  };
}
