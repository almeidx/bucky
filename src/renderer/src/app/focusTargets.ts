import { createRef } from "react";

// The workspace elements commands move focus to. The components that render
// them attach these refs; actions and shortcuts focus through them.
export const objectTableRef = createRef<HTMLDivElement>();
export const pathInputRef = createRef<HTMLInputElement>();
export const filterInputRef = createRef<HTMLInputElement>();

export function focusPathInput(): void {
	pathInputRef.current?.focus();
	pathInputRef.current?.select();
}

export function focusFilterInput(): void {
	filterInputRef.current?.focus();
	filterInputRef.current?.select();
}
