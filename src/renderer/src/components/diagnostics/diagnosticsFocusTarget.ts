import { takeCommandPaletteReturnFocus } from "../command/commandPaletteFocusTarget.js";

let returnFocusTarget: HTMLElement | null = null;

export function rememberDiagnosticsReturnFocus(): void {
  if (typeof document === "undefined") {
    returnFocusTarget = null;
    return;
  }
  const activeElement = document.activeElement;
  const activeTarget =
    activeElement instanceof HTMLElement && activeElement !== document.body ? activeElement : null;
  returnFocusTarget = takeCommandPaletteReturnFocus() ?? activeTarget;
}

export function restoreDiagnosticsReturnFocus(): void {
  resolveDiagnosticsFinalFocus(takeDiagnosticsReturnFocus())?.focus();
}

export function takeDiagnosticsReturnFocus(): HTMLElement | null {
  const target = returnFocusTarget;
  returnFocusTarget = null;
  return target;
}

export function resolveDiagnosticsFinalFocus(
  rememberedTarget: HTMLElement | null,
): HTMLElement | null {
  if (typeof document === "undefined") {
    return null;
  }
  if (rememberedTarget?.isConnected) {
    return rememberedTarget;
  }
  return (
    document.querySelector<HTMLElement>("[aria-label='Open diagnostics']") ??
    document.querySelector<HTMLElement>("[aria-label='More workspace actions']") ??
    document.querySelector<HTMLElement>("[aria-label='Path or S3 URI']") ??
    document.querySelector<HTMLElement>("[data-slot='object-table-scroll']")
  );
}
