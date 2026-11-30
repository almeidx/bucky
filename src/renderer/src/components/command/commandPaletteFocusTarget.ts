import { onAppSessionReset } from "../../state/appSession.js";

let returnFocusTarget: HTMLElement | null = null;

export function rememberCommandPaletteReturnFocus(target: HTMLElement | null): void {
	returnFocusTarget = target;
}

export function restoreCommandPaletteReturnFocus(): void {
	takeCommandPaletteReturnFocus()?.focus();
}

export function takeCommandPaletteReturnFocus(): HTMLElement | null {
	const target = returnFocusTarget;
	returnFocusTarget = null;
	return target?.isConnected ? target : null;
}

export function resetCommandPaletteReturnFocus(): void {
	returnFocusTarget = null;
}

onAppSessionReset(resetCommandPaletteReturnFocus);
