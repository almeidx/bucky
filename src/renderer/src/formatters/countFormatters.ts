export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return `${count.toLocaleString()} ${count === 1 ? singular : plural}`;
}

export function formatItemCount(count: number): string {
  return pluralize(count, "item");
}

export function formatSelectionCount(count: number): string {
  return count === 0 ? "No selection" : `${count.toLocaleString()} selected`;
}
