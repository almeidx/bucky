import type {
  BrowseTabState,
  ConnectionId,
  ObjectRow,
  TabId,
} from "../../../../../shared/types.js";
import type { ObjectSelectionKeyboardPlanOptions } from "./objectSelectionKeyboardPlanTypes.js";

export const keyboardPlanRows: ObjectRow[] = [
  keyboardPlanRow("prefix:configs/", "prefix", "configs/"),
  keyboardPlanRow("object:manifest.json", "object", "manifest.json"),
  keyboardPlanRow("object:README.md", "object", "README.md"),
];

export const keyboardPlanTab: BrowseTabState = {
  id: "tab-1" as TabId,
  connectionId: "connection-1" as ConnectionId,
  bucket: "example-backups",
  prefix: "",
  filterText: "",
  selectedKeys: [],
  selectedRowIds: [],
  loaded: true,
};

export function keyboardPlanOptions(
  overrides: Partial<ObjectSelectionKeyboardPlanOptions> = {},
): ObjectSelectionKeyboardPlanOptions {
  return {
    activeTab: keyboardPlanTab,
    key: "ArrowDown",
    pageSize: 10,
    previewOverlayOpen: false,
    rows: keyboardPlanRows,
    shiftKey: false,
    visibleRows: keyboardPlanRows,
    ...overrides,
  };
}

function keyboardPlanRow(id: string, type: ObjectRow["type"], key: string): ObjectRow {
  return {
    displayName: key,
    id,
    key,
    type,
  };
}
