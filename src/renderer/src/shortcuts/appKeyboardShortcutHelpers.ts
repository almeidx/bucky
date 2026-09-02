export { isPreviewableObjectRow } from "../app/state/appCollectionState.js";

export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName.toLowerCase();
  return target.isContentEditable || tag === "input" || tag === "textarea" || tag === "select";
}

export function isPreviewShortcutKey(key: string): boolean {
  return key === " " || key === "Spacebar";
}
