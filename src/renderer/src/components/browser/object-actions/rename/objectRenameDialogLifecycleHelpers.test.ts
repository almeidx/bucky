import { describe, expect, it } from "vitest";
import type { DialogState } from "../../../../state/dialogStore.js";
import type { ObjectPageState } from "../../../../state/objectPageStore.js";
import {
  closeStaleRenameDialog,
  renameSelectionChangedStatus,
  renameStartFailedStatus,
} from "./objectRenameDialogLifecycleState.js";
import {
  applyObjectPageUpdate,
  browseTab,
  objectPage,
  renameDialog,
} from "./objectRenameActionHelpersTestHelpers.js";

describe("object rename dialog lifecycle helpers", () => {
  it("formats rename status messages consistently", () => {
    expect(renameSelectionChangedStatus("copy")).toBe(
      "Copy selection changed. Select the items again to copy.",
    );
    expect(renameSelectionChangedStatus("move")).toBe(
      "Rename selection changed. Select the items again to rename or move.",
    );
    expect(renameStartFailedStatus("copy", new Error("access denied"))).toBe(
      "Copy start failed: access denied",
    );
    expect(renameStartFailedStatus("move", new Error("access denied"))).toBe(
      "Rename start failed: access denied",
    );
  });

  it("closes stale rename dialogs and marks the object page stale", () => {
    const dialog = renameDialog();
    let dialogState: DialogState = dialog;
    let page: ObjectPageState = objectPage();

    const closed = closeStaleRenameDialog({
      dialog,
      latestActiveTab: () => browseTab({ prefix: "other/" }),
      setDialog: (update) => {
        dialogState = typeof update === "function" ? update(dialogState) : update;
      },
      setObjectPage: (update) => {
        page = applyObjectPageUpdate(page, update);
      },
    });

    expect(closed).toBe(true);
    expect(dialogState).toEqual({ kind: "none" });
    expect(page.status).toBe("Rename selection changed. Select the items again to rename or move.");
  });

  it("keeps active rename dialogs open", () => {
    const dialog = renameDialog();
    let mutated = false;

    const closed = closeStaleRenameDialog({
      dialog,
      latestActiveTab: () => browseTab(),
      setDialog: () => {
        mutated = true;
      },
      setObjectPage: () => {
        mutated = true;
      },
    });

    expect(closed).toBe(false);
    expect(mutated).toBe(false);
  });
});
