import type { BrowseTabState } from "./types.js";

export function nowIso(): string {
	return new Date().toISOString();
}

export function createId<T extends string>(prefix: string): string & { readonly __brand: T } {
	const crypto = globalThis.crypto;
	const id =
		typeof crypto?.randomUUID === "function"
			? crypto.randomUUID()
			: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
	return `${prefix}_${id}` as string & { readonly __brand: T };
}

export function createDefaultTab(): BrowseTabState {
	return {
		id: createId<"TabId">("tab"),
		prefix: "",
		filterText: "",
		selectedKeys: [],
		selectedRowIds: [],
		loaded: false,
		historyBack: [],
		historyForward: [],
	};
}
