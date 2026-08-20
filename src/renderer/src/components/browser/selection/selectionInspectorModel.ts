import { formatCount } from "../../../../../shared/modelFormatting.js";
import type { ObjectRow } from "../../../../../shared/types.js";

export const SELECTION_INSPECTOR_VISIBLE_ROW_LIMIT = 8;

export interface SelectionInspectorModel {
  folderMarkerCount: number;
  hiddenRowCount: number;
  loadedBytes: number;
  objectCount: number;
  prefixCount: number;
  showFolderMarkers: boolean;
  showLoadedSize: boolean;
  singleRow?: ObjectRow;
  title: string;
  visibleRows: ObjectRow[];
}

export function buildSelectionInspectorModel(rows: ObjectRow[]): SelectionInspectorModel {
  const singleRow = rows.length === 1 ? rows[0] : undefined;
  const prefixCount = rows.filter((row) => row.type === "prefix").length;
  const folderMarkerCount = rows.filter((row) => row.type === "folder-marker").length;
  const objectCount = rows.filter((row) => row.type === "object").length;
  const loadedBytes = rows.reduce((total, row) => total + (row.size ?? 0), 0);

  return {
    folderMarkerCount,
    hiddenRowCount: Math.max(0, rows.length - SELECTION_INSPECTOR_VISIBLE_ROW_LIMIT),
    loadedBytes,
    objectCount,
    prefixCount,
    showFolderMarkers: folderMarkerCount > 0,
    showLoadedSize: objectCount > 0,
    singleRow,
    title: singleRow ? singleRow.key : `${formatCount(rows.length)} selected`,
    visibleRows: rows.slice(0, SELECTION_INSPECTOR_VISIBLE_ROW_LIMIT),
  };
}
