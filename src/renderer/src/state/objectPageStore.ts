import { useSelector } from "@tanstack/react-store";
import type { ObjectRow } from "../../../shared/types.js";
import { sessionStore, type Update } from "./appSession.js";

export const DIRECT_JUMP_RESOLVING_STATUS = "Resolving path.";
export const REFRESH_TO_LOAD_STATUS = "Refresh to load.";

export interface ObjectPageState {
	rows: ObjectRow[];
	continuationToken?: string;
	continuationMessage?: string;
	continuationStatus?: "failed" | "row-ceiling";
	directJumpFeedback?: "field" | "page";
	directJumpFieldError?: string;
	directJumpPreviousStatus?: string;
	directJumpSubmittedValue?: string;
	isTruncated: boolean;
	loading: boolean;
	status: string;
	transition?: "navigation";
	fullyLoaded: boolean;
}

export function emptyObjectPage(status: string, loading = false): ObjectPageState {
	return { rows: [], isTruncated: false, loading, status, fullyLoaded: false };
}

export const INITIAL_OBJECT_PAGE_STATE = emptyObjectPage("No prefix loaded.");

export const objectPageStore = sessionStore(INITIAL_OBJECT_PAGE_STATE, (store) => ({
	resetObjectPage(): void {
		store.setState(() => INITIAL_OBJECT_PAGE_STATE);
	},
	setObjectPage(update: Update<ObjectPageState>): void {
		store.setState((state) => (typeof update === "function" ? update(state) : update));
	},
}));

export function resetObjectPage(): void {
	objectPageStore.actions.resetObjectPage();
}

export function setObjectPage(update: Update<ObjectPageState>): void {
	objectPageStore.actions.setObjectPage(update);
}

export function getObjectPage(): ObjectPageState {
	return objectPageStore.state;
}

export function useObjectPageState(): ObjectPageState {
	return useSelector(objectPageStore);
}

export function getObjectPageRows(): ObjectRow[] {
	return objectPageStore.state.rows;
}

export function useObjectPageRows(): ObjectRow[] {
	return useSelector(objectPageStore, (state) => state.rows);
}

export function useObjectPageStatus(): string {
	return useSelector(objectPageStore, (state) => state.status);
}

export function useObjectPageFieldDirectJumpFeedback(): {
	error?: string;
	loading: boolean;
	submittedValue?: string;
} {
	const target = useSelector(objectPageStore, (state) => state.directJumpFeedback);
	const error = useSelector(objectPageStore, (state) => state.directJumpFieldError);
	const loading = useSelector(objectPageStore, (state) => state.loading);
	const status = useSelector(objectPageStore, (state) => state.status);
	const submittedValue = useSelector(objectPageStore, (state) => state.directJumpSubmittedValue);
	return target === "field"
		? { error, loading: loading && status === DIRECT_JUMP_RESOLVING_STATUS, submittedValue }
		: { error: undefined, loading: false, submittedValue: undefined };
}
