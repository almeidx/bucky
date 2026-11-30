import type { SortColumn, SortDirection } from "../../../../shared/types.js";
import type { DialogState } from "../../state/dialogStore.js";

export type LoadAllReason = Extract<DialogState, { kind: "load-all" }>["reason"];
export type LoadAllSort = { column: SortColumn; direction: SortDirection };
