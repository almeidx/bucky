import { patchTabSelectionInState } from "../tabSelectionPatch.js";
import { describe, expect, it } from "vitest";
import type { TabId } from "../../../../../../shared/types.js";
import {
  buildOptimisticDeletePlan,
  optimisticDeleteInspectorDetails,
  optimisticDeleteLoadedRowsStatus,
  optimisticDeleteObjectPage,
} from "./optimisticDeleteState.js";
import {
  appState,
  browseTab,
  deletedPrefixChildRow,
  deletedPrefixRow,
  deletedRow,
  headDetails,
  keptRow,
  objectPage,
  optimisticDeleteTabId,
} from "./optimisticDeleteStateTestHelpers.js";

describe("optimistic delete cleanup state", () => {
  it("clears inspector details for deleted keys and prefixes only", () => {
    expect(
      optimisticDeleteInspectorDetails(headDetails(deletedRow.key), new Set([deletedRow.key]), []),
    ).toBeUndefined();
    expect(
      optimisticDeleteInspectorDetails(headDetails("logs/audit.json"), new Set(), ["logs/"]),
    ).toBeUndefined();

    const details = headDetails(keptRow.key);
    expect(optimisticDeleteInspectorDetails(details, new Set([deletedRow.key]), ["logs/"])).toBe(
      details,
    );
  });

  it("patches only the matching tab selection in app state", () => {
    const tab = browseTab({ selectedKeys: [deletedRow.key], selectedRowIds: [deletedRow.id] });
    const otherTab = browseTab({ id: "tab-2" as TabId, selectedKeys: [keptRow.key] });
    const patch = { selectedKeys: [keptRow.key], selectedRowIds: [keptRow.id] };

    expect(
      patchTabSelectionInState(appState([tab, otherTab]), optimisticDeleteTabId, patch),
    ).toEqual(appState([{ ...tab, ...patch }, otherTab]));
  });
});

describe("optimistic delete loaded-row state", () => {
  it("removes deleted object rows and prefix-contained rows from loaded pages", () => {
    expect(
      optimisticDeleteObjectPage(
        objectPage([deletedRow, keptRow, deletedPrefixRow, deletedPrefixChildRow]),
        new Set([deletedRow.key]),
        ["logs/"],
      ),
    ).toEqual({
      ...objectPage([deletedRow, keptRow, deletedPrefixRow, deletedPrefixChildRow]),
      rows: [keptRow],
      status: optimisticDeleteLoadedRowsStatus(3),
    });
  });

  it("returns the existing page when no loaded rows are removed", () => {
    const page = objectPage([keptRow]);

    expect(optimisticDeleteObjectPage(page, new Set([deletedRow.key]), ["logs/"])).toBe(page);
  });
});

describe("optimistic delete selection state", () => {
  it("builds selection cleanup from legacy selected-key state", () => {
    const plan = buildOptimisticDeletePlan(
      browseTab({
        selectedKeys: [deletedRow.key, keptRow.key, deletedPrefixChildRow.key],
      }),
      [deletedRow, keptRow, deletedPrefixChildRow],
      [deletedRow.key],
      ["logs/"],
    );

    expect([...plan.removedRowIds]).toEqual([deletedRow.id, deletedPrefixChildRow.id]);
    expect(plan.selectionPatch).toEqual({
      selectedKeys: [keptRow.key],
      selectedRowIds: [keptRow.id],
    });
  });

  it("does not emit selection patches when selection is unchanged", () => {
    expect(
      buildOptimisticDeletePlan(
        browseTab({ selectedKeys: [keptRow.key], selectedRowIds: [keptRow.id] }),
        [deletedRow, keptRow],
        [deletedRow.key],
        [],
      ).selectionPatch,
    ).toBeUndefined();
  });
});
