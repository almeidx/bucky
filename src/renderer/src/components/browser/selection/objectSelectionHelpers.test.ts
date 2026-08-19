import { describe, expect, it } from "vitest";
import type {
  BrowseTabState,
  ConnectionId,
  ObjectRow,
  TabId,
} from "../../../../../shared/types.js";
import { currentKeyboardRowIndex, rowAtKeyboardFocus } from "./objectSelectionKeyboardFocus.js";
import { pointerSelectionRowIds } from "./objectSelectionPointerActions.js";
import { clampedVisibleRowIndex } from "./objectSelectionRowRange.js";
import { selectionPatchForRowIds, tabHasSelection } from "./objectSelectionState.js";

const connectionId = "connection-1" as ConnectionId;
const tabId = "tab-1" as TabId;

const rows: ObjectRow[] = [
  row("prefix:configs/", "prefix", "configs/"),
  row("object:manifest.json", "object", "manifest.json"),
  row("object:README.md", "object", "README.md"),
];

const tab: BrowseTabState = {
  id: tabId,
  connectionId,
  bucket: "example-backups",
  prefix: "",
  filterText: "",
  selectedKeys: [],
  selectedRowIds: [],
  loaded: true,
};

describe("objectSelectionHelpers", () => {
  it("builds stable selection patches from row ids", () => {
    expect(
      selectionPatchForRowIds(rows, [
        "object:manifest.json",
        "object:manifest.json",
        "missing",
        "prefix:configs/",
      ]),
    ).toEqual({
      selectedKeys: ["manifest.json", "configs/"],
      selectedRowIds: ["object:manifest.json", "prefix:configs/"],
    });
  });

  it("preserves selected row id fallbacks for pointer range selection", () => {
    const selectedTab = {
      ...tab,
      selectedKeys: ["manifest.json"],
      selectedRowIds: ["object:manifest.json"],
    };

    expect(
      pointerSelectionRowIds({
        index: 2,
        rows,
        row: rows[2]!,
        selectedIndexAnchor: 0,
        shiftKey: true,
        toggleKey: false,
        tab: selectedTab,
        visibleRows: rows,
      }),
    ).toEqual(["object:manifest.json", "prefix:configs/", "object:README.md"]);
  });

  it("toggles pointer selections and replaces ordinary clicks", () => {
    const selectedTab = {
      ...tab,
      selectedKeys: ["manifest.json"],
      selectedRowIds: ["object:manifest.json"],
    };

    expect(
      pointerSelectionRowIds({
        index: 1,
        rows,
        row: rows[1]!,
        shiftKey: false,
        toggleKey: true,
        tab: selectedTab,
        visibleRows: rows,
      }),
    ).toEqual([]);
    expect(
      pointerSelectionRowIds({
        index: 2,
        rows,
        row: rows[2]!,
        shiftKey: false,
        toggleKey: false,
        tab: selectedTab,
        visibleRows: rows,
      }),
    ).toEqual(["object:README.md"]);
  });

  it("prefers focused row, then anchor, then restored selection for keyboard focus", () => {
    const selectedTab = {
      ...tab,
      selectedKeys: ["README.md"],
      selectedRowIds: ["object:README.md"],
    };

    expect(
      currentKeyboardRowIndex({
        focusedRowId: "object:manifest.json",
        rows,
        selectedIndexAnchor: 2,
        tab: selectedTab,
        visibleRows: rows,
      }),
    ).toBe(1);
    expect(
      currentKeyboardRowIndex({
        rows,
        selectedIndexAnchor: 1,
        tab: selectedTab,
        visibleRows: rows,
      }),
    ).toBe(1);
    expect(
      currentKeyboardRowIndex({
        rows,
        tab: selectedTab,
        visibleRows: rows,
      }),
    ).toBe(2);
  });

  it("clamps keyboard indexes and returns focused rows", () => {
    expect(clampedVisibleRowIndex(-1, rows)).toBe(0);
    expect(clampedVisibleRowIndex(99, rows)).toBe(2);
    expect(
      rowAtKeyboardFocus({
        focusedRowId: "object:README.md",
        rows,
        tab,
        visibleRows: rows,
      }),
    ).toEqual(rows[2]);
  });

  it("detects tab selection from legacy and row-id fields", () => {
    expect(tabHasSelection(tab)).toBe(false);
    expect(tabHasSelection({ ...tab, selectedKeys: ["manifest.json"] })).toBe(true);
    expect(tabHasSelection({ ...tab, selectedRowIds: ["object:manifest.json"] })).toBe(true);
  });
});

function row(id: string, type: ObjectRow["type"], key: string): ObjectRow {
  return {
    id,
    type,
    key,
    displayName: key,
  };
}
