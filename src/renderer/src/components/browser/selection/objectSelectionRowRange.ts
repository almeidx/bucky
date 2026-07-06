import type { ObjectRow } from "../../../../../shared/types.js";

export function clampedVisibleRowIndex(index: number, visibleRows: ObjectRow[]): number {
  return Math.min(Math.max(index, 0), visibleRows.length - 1);
}

export function validRowIndex(
  index: number | undefined,
  visibleRows: ObjectRow[],
): index is number {
  return index !== undefined && index >= 0 && index < visibleRows.length;
}

export function rowRange(rows: ObjectRow[], firstIndex: number, secondIndex: number): ObjectRow[] {
  const [start, end] = [firstIndex, secondIndex].sort((left, right) => left - right) as [
    number,
    number,
  ];
  return rows.slice(start, end + 1);
}
