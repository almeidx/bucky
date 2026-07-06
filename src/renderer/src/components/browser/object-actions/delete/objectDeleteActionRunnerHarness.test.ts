import { describe, expect, it, vi } from "vitest";
import type { BrowseTabState } from "../../../../../../shared/types.js";
import { createHarness } from "./objectDeleteActionRunnerHarness.js";
import { activeTab, objectPage, operationReport } from "./objectDeleteActionRunnerTestFixtures.js";
import type { StartDelete } from "./objectDeleteActionRunnerTestTypes.js";
import { confirmDeleteDialogState } from "./objectDeleteState.js";
import { objectRow, prefixRow, source } from "./objectDeleteActionRunnerTestFixtures.js";

describe("objectDeleteActionRunnerHarness", () => {
  it("keeps harness shape and default state stable", () => {
    const harness = createHarness();

    expect(Object.keys(harness).sort()).toEqual([
      "actions",
      "api",
      "applyOptimisticDelete",
      "dialog",
      "latestActiveTab",
      "page",
      "setDialog",
      "setObjectPage",
    ]);
    expect(harness.dialog).toEqual({ kind: "none" });
    expect(harness.page).toEqual(objectPage());
  });

  it("uses default request wiring from the active tab and selected rows", async () => {
    const harness = createHarness();

    await harness.actions.requestDelete();

    expect(harness.api.bucketVersioning).toHaveBeenCalledOnce();
    expect(harness.latestActiveTab).toHaveBeenCalledOnce();
    expect(harness.dialog).toMatchObject({
      kind: "confirm-delete",
      keys: ["docs/report.txt"],
      prefixes: ["docs/photos/"],
    });
  });

  it("merges partial API and active-tab overrides with defaults", async () => {
    const startDelete = vi.fn<StartDelete>(async () => operationReport());
    const latestActiveTab = vi.fn<() => BrowseTabState | undefined>(() => activeTab());
    const dialog = confirmDeleteDialogState(source, { keys: [objectRow.key], prefixes: [] }, false);
    const harness = createHarness({
      api: { startDelete },
      dialog,
      latestActiveTab,
    });

    await harness.actions.confirmDelete();

    expect(latestActiveTab).toHaveBeenCalledTimes(2);
    expect(startDelete).toHaveBeenCalledOnce();
  });

  it("exposes live dialog and page state through getters", () => {
    const harness = createHarness();
    const nextDialog = confirmDeleteDialogState(
      source,
      { keys: [], prefixes: [prefixRow.key] },
      false,
    );
    const nextPage = {
      ...objectPage(),
      isTruncated: true,
      loading: true,
      status: "Deleting.",
      fullyLoaded: false,
    };

    harness.setDialog(nextDialog);
    harness.setObjectPage(nextPage);

    expect(harness.dialog).toBe(nextDialog);
    expect(harness.page).toBe(nextPage);

    harness.setDialog((current) =>
      current.kind === "confirm-delete" ? { ...current, typed: prefixRow.key } : current,
    );
    harness.setObjectPage((current) => ({ ...current, status: "Updated." }));

    expect(harness.dialog).toEqual({ ...nextDialog, typed: prefixRow.key });
    expect(harness.page).toEqual({ ...nextPage, status: "Updated." });
  });
});
