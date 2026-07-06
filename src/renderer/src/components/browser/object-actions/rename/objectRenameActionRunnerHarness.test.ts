import { describe, expect, it, vi } from "vitest";
import type { BrowseTabState } from "../../../../../../shared/types.js";
import { createHarness } from "./objectRenameActionRunnerHarness.js";
import {
  activeTab,
  objectPage,
  operationReport,
  renameDialog,
} from "./objectRenameActionRunnerTestFixtures.js";
import type { StartRename } from "./objectRenameActionRunnerTestTypes.js";

describe("objectRenameActionRunnerHarness", () => {
  it("keeps harness shape and default state stable", () => {
    const harness = createHarness();

    expect(Object.keys(harness).sort()).toEqual([
      "actions",
      "api",
      "applyOptimisticSingleObjectRename",
      "dialog",
      "latestActiveTab",
      "page",
      "setDialog",
      "setObjectPage",
    ]);
    expect(harness.dialog).toEqual({ kind: "none" });
    expect(harness.page).toEqual(objectPage());
  });

  it("uses default rename API and latest active tab wiring", async () => {
    const dialog = renameDialog();
    const harness = createHarness({ dialog });

    await harness.actions.confirmRename();

    expect(harness.latestActiveTab).toHaveBeenCalledOnce();
    expect(harness.api.startRename).toHaveBeenCalledOnce();
    expect(harness.applyOptimisticSingleObjectRename).toHaveBeenCalledOnce();
    expect(harness.dialog).toEqual({ kind: "none" });
  });

  it("merges partial API and active-tab overrides with defaults", async () => {
    const startRename = vi.fn<StartRename>(async () => operationReport());
    const latestActiveTab = vi.fn<() => BrowseTabState | undefined>(() => activeTab());
    const harness = createHarness({
      api: { startRename },
      dialog: renameDialog(),
      latestActiveTab,
    });

    await harness.actions.confirmRename();

    expect(latestActiveTab).toHaveBeenCalledOnce();
    expect(startRename).toHaveBeenCalledOnce();
  });

  it("exposes live dialog and page state through getters", () => {
    const harness = createHarness();
    const nextDialog = renameDialog({ destinationPrefix: "archive/" });
    const nextPage = {
      ...objectPage(),
      isTruncated: true,
      loading: true,
      status: "Renaming.",
      fullyLoaded: false,
    };

    harness.setDialog(nextDialog);
    harness.setObjectPage(nextPage);

    expect(harness.dialog).toBe(nextDialog);
    expect(harness.page).toBe(nextPage);

    harness.setDialog((current) =>
      current.kind === "rename" ? { ...current, typed: "confirm" } : current,
    );
    harness.setObjectPage((current) => ({ ...current, status: "Updated." }));

    expect(harness.dialog).toEqual({ ...nextDialog, typed: "confirm" });
    expect(harness.page).toEqual({ ...nextPage, status: "Updated." });
  });

  it("captures the dialog used by actions at harness construction", async () => {
    const harness = createHarness();
    const nextDialog = renameDialog();

    harness.setDialog(nextDialog);

    await harness.actions.confirmRename();

    expect(harness.dialog).toBe(nextDialog);
    expect(harness.latestActiveTab).not.toHaveBeenCalled();
    expect(harness.api.startRename).not.toHaveBeenCalled();
    expect(harness.applyOptimisticSingleObjectRename).not.toHaveBeenCalled();
  });
});
