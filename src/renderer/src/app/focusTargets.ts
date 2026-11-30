import { createRef } from "react";

// The elements focus is moved to from elsewhere. The components that render
// them attach these refs; actions and shortcuts focus through them.
export const objectTableRef = createRef<HTMLDivElement>();
export const pathInputRef = createRef<HTMLInputElement>();
export const filterInputRef = createRef<HTMLInputElement>();
export const newConnectionButtonRef = createRef<HTMLButtonElement>();
/** The toolbar control that opens diagnostics: its button, or the menu holding its item when the toolbar is compact. */
export const diagnosticsOpenerRef = createRef<HTMLButtonElement>();

export function focusPathInput(): void {
	pathInputRef.current?.focus();
	pathInputRef.current?.select();
}

export function focusFilterInput(): void {
	filterInputRef.current?.focus();
	filterInputRef.current?.select();
}
