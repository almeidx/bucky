import type { estimateLoadAll } from "../../../shared/model.js";
import type { SortColumn, SortDirection } from "../../../shared/types.js";
import type { DialogSource } from "./dialogSources.js";

export type LoadAllDialogState = {
  kind: "load-all";
  source: DialogSource;
  reason: "filter" | "manual" | "sort";
  estimate: ReturnType<typeof estimateLoadAll>;
  filterText: string;
  loadedCount: number;
  sort?: { column: SortColumn; direction: SortDirection };
};

export type RowCeilingDialogState = {
  kind: "row-ceiling";
  loadedCount: number;
  ceiling: number;
  nextCeiling: number;
};

export type LoadDialogState = LoadAllDialogState | RowCeilingDialogState;
