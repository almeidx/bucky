import type { KeyboardEvent } from "react";

export function openSidebarBucketContextMenuFromKeyboard(
  event: KeyboardEvent<HTMLButtonElement>,
): boolean {
  if (event.key !== "ContextMenu" && !(event.shiftKey && event.key === "F10")) {
    return false;
  }
  event.preventDefault();
  event.stopPropagation();
  const bounds = event.currentTarget.getBoundingClientRect();
  event.currentTarget.dispatchEvent(
    new MouseEvent("contextmenu", {
      bubbles: true,
      cancelable: true,
      clientX: Math.round(bounds.left + 24),
      clientY: Math.round(bounds.top + Math.min(bounds.height / 2, 24)),
    }),
  );
  return true;
}
