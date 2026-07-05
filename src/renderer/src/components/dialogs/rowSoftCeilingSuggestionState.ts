export function suggestedRowSoftCeiling(loadedCount: number, ceiling: number): number {
  return Math.max(loadedCount + 1000, ceiling + 1000, ceiling * 2);
}
