import { describe, expect, it } from "vitest";
import type { TabId } from "../../../../../../shared/types.js";
import {
  optimisticDeleteInspectorDetails,
  patchTabSelectionInState,
} from "./optimisticDeleteState.js";
import {
  appState,
  browseTab,
  deletedRow,
  headDetails,
  keptRow,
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
