import { describe, expect, it } from "vitest";
import type {
  BrowseTabState,
  ConnectionId,
  ObjectRow,
  TabId,
} from "../../../../../shared/types.js";
import { currentKeyboardRowIndex, rowAtKeyboardFocus } from "./objectSelectionKeyboardFocus.js";
import { pointerSelectionPlan } from "./objectSelectionPointerActions.js";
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

  it("replaces pointer range selection from a stable row anchor", () => {
    expect(
      pointerSelectionPlan({
        currentRowIds: ["prefix:configs/"],
        index: 2,
        row: rows[2]!,
        selectionAnchorRowId: "object:manifest.json",
        shiftKey: true,
        toggleKey: false,
        visibleRows: rows,
      }),
    ).toEqual({
      rowIds: ["object:manifest.json", "object:README.md"],
      selectionAnchorRowId: "object:manifest.json",
    });
  });

  it("toggles pointer selections and replaces ordinary clicks", () => {
    expect(
      pointerSelectionPlan({
        currentRowIds: ["object:manifest.json"],
        index: 1,
        row: rows[1]!,
        shiftKey: false,
        toggleKey: true,
        visibleRows: rows,
      }),
    ).toEqual({ rowIds: [], selectionAnchorRowId: "object:manifest.json" });
    expect(
      pointerSelectionPlan({
        currentRowIds: ["object:manifest.json"],
        index: 2,
        row: rows[2]!,
        shiftKey: false,
        toggleKey: false,
        visibleRows: rows,
      }),
    ).toEqual({
      rowIds: ["object:README.md"],
      selectionAnchorRowId: "object:README.md",
    });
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
        selectionAnchorRowId: "object:README.md",
        tab: selectedTab,
        visibleRows: rows,
      }),
    ).toBe(1);
    expect(
      currentKeyboardRowIndex({
        rows,
        selectionAnchorRowId: "object:manifest.json",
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
