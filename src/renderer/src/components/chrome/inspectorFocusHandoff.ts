import type { RefObject } from "react";

export type InspectorFocusRestore = () => void;

export function captureInspectorFocusHandoff(
  tableRef: RefObject<HTMLDivElement | null>,
): InspectorFocusRestore | undefined {
  const activeElement = typeof document === "undefined" ? undefined : document.activeElement;
  if (
    typeof Element === "undefined" ||
    !(activeElement instanceof Element) ||
    !activeElement.closest("aside.inspector")
  ) {
    return undefined;
  }

  return () => {
    const currentFocus = document.activeElement;
    if (
      currentFocus instanceof Element &&
      currentFocus !== document.body &&
      !currentFocus.closest("aside.inspector")
    ) {
      return;
    }
    tableRef.current?.querySelector<HTMLElement>("[role='grid']")?.focus({ preventScroll: true });
  };
}
