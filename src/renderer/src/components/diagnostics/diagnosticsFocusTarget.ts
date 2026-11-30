import { objectTableRef, pathInputRef } from "../../app/focusTargets.js";
import { captureActiveElement, rememberReturnFocus, takeReturnFocus } from "../dialogs/returnFocus.js";

/** Called when the panel is asked to open: it returns focus to whatever the command palette was opened from, else to what has focus now. */
export function rememberDiagnosticsReturnFocus(): void {
	rememberReturnFocus("diagnostics", takeReturnFocus("command-palette") ?? captureActiveElement());
}

/** Puts focus back when the panel failed to open. */
export function restoreDiagnosticsReturnFocus(): void {
	resolveDiagnosticsFinalFocus(takeReturnFocus("diagnostics"))?.focus();
}

export function resolveDiagnosticsFinalFocus(rememberedTarget: HTMLElement | null): HTMLElement | null {
	if (rememberedTarget?.isConnected) {
		return rememberedTarget;
	}
	return (
		document.querySelector<HTMLElement>("[aria-label='Open diagnostics']") ??
		document.querySelector<HTMLElement>("[aria-label='More workspace actions']") ??
		pathInputRef.current ??
		objectTableRef.current
	);
}
