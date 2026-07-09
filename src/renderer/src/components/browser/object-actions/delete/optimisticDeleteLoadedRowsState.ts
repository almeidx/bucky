import { formatCount } from "../../../../../../shared/model.js";
import type { ObjectPageState } from "../../../../state/objectPageStore.js";
import { isRowDeletedByRequest } from "../../../../app/state/appCollectionState.js";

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
