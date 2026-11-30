import { onAppSessionReset } from "../../state/appSession.js";

// Where focus goes when an overlay closes. The surface that opens one may
// already have lost focus (a command palette or menu held it), so it leaves
// the element to return to here and the overlay takes it over when it mounts.

/** Who left an element behind: the palette for the dialog a command opens, a menu or button for the move dialog, the open-diagnostics action for its panel. */
export type ReturnFocusHandoff = "command-palette" | "object-operation" | "diagnostics";

const remembered = new Map<ReturnFocusHandoff, HTMLElement>();

onAppSessionReset(() => remembered.clear());

export function captureActiveElement(): HTMLElement | null {
	const activeElement = document.activeElement;
	return activeElement instanceof HTMLElement && activeElement !== document.body ? activeElement : null;
}

export function rememberReturnFocus(handoff: ReturnFocusHandoff, target: HTMLElement | null): void {
	if (target) {
		remembered.set(handoff, target);
	} else {
		remembered.delete(handoff);
	}
}

/** Claims the element left for `handoff`; null when none was left or it is gone from the page. */
export function takeReturnFocus(handoff: ReturnFocusHandoff): HTMLElement | null {
	const target = remembered.get(handoff);
	remembered.delete(handoff);
	return target?.isConnected ? target : null;
}

export function firstConnected(candidates: readonly (HTMLElement | null)[]): HTMLElement | null {
	return candidates.find((candidate) => candidate?.isConnected) ?? null;
}
