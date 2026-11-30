import { filterInputRef, pathInputRef } from "../app/focusTargets.js";

export function focusPathInput(): void {
	pathInputRef.current?.focus();
	pathInputRef.current?.select();
}

export function focusFilterInput(): void {
	filterInputRef.current?.focus();
	filterInputRef.current?.select();
}
