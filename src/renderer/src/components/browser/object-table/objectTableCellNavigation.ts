export type ObjectTableHorizontalNavigationKey = "ArrowLeft" | "ArrowRight";

export function isObjectTableHorizontalNavigationKey(
  key: string,
): key is ObjectTableHorizontalNavigationKey {
  return key === "ArrowLeft" || key === "ArrowRight";
}

export function nextObjectTableColumnIndex(
  current: number,
  key: ObjectTableHorizontalNavigationKey,
  visibleColumnIndices: readonly number[],
): number {
  const currentPosition = visibleColumnIndices.indexOf(current);
  const normalizedPosition = currentPosition < 0 ? 0 : currentPosition;
  const direction = key === "ArrowRight" ? 1 : -1;
  const nextPosition = Math.max(
    0,
    Math.min(visibleColumnIndices.length - 1, normalizedPosition + direction),
  );
  return visibleColumnIndices[nextPosition] ?? 1;
}

export function objectTableVisibleColumnIndices(table: HTMLTableElement | null): number[] {
  const firstDataRow = table?.tBodies[0]?.querySelector<HTMLTableRowElement>(
    'tr:not([aria-hidden="true"])',
  );
  if (!firstDataRow || typeof window === "undefined") {
    return [1];
  }
  const indices = Array.from(firstDataRow.cells).flatMap((cell) => {
    if (window.getComputedStyle(cell).display === "none") {
      return [];
    }
    const columnIndex = Number(cell.getAttribute("aria-colindex"));
    return Number.isInteger(columnIndex) ? [columnIndex] : [];
  });
  return indices.length > 0 ? indices : [1];
}
