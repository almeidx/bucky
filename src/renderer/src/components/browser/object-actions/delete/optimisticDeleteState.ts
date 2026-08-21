import { formatCount } from "../../../../../../shared/modelFormatting.js";
import type { HeadObjectDetails } from "../../../../../../shared/types.js";
import {
  isObjectKeyDeletedByRequest,
  isRowDeletedByRequest,
} from "../../../../app/state/appCollectionState.js";
import type { ObjectPageState } from "../../../../state/objectPageStore.js";
export { buildOptimisticDeletePlan } from "./optimisticDeletePlanState.js";
export type { OptimisticDeletePlan } from "./optimisticDeletePlanState.js";

export function optimisticDeleteInspectorDetails(
  current: HeadObjectDetails | undefined,
  deletedKeySet: ReadonlySet<string>,
  prefixes: readonly string[],
): HeadObjectDetails | undefined {
  return current && isObjectKeyDeletedByRequest(current.key, deletedKeySet, prefixes)
    ? undefined
    : current;
}

export function optimisticDeleteObjectPage(
  current: ObjectPageState,
  deletedKeySet: ReadonlySet<string>,
  prefixes: readonly string[],
): ObjectPageState {
  const rows = current.rows.filter((row) => !isRowDeletedByRequest(row, deletedKeySet, prefixes));
  const removedCount = current.rows.length - rows.length;
  if (removedCount === 0) {
    return current;
  }

  return {
    ...current,
    rows,
    status: optimisticDeleteLoadedRowsStatus(removedCount),
  };
}

export function optimisticDeleteLoadedRowsStatus(removedCount: number): string {
  return `Delete queued; removed ${formatCount(removedCount)} loaded ${
    removedCount === 1 ? "row" : "rows"
  }.`;
}
