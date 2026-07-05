import type { DialogSource } from "./dialogSources.js";

export function isSameDialogSource(left: DialogSource, right: DialogSource): boolean {
  return (
    left.tabId === right.tabId &&
    left.connectionId === right.connectionId &&
    left.bucket === right.bucket &&
    left.prefix === right.prefix
  );
}
