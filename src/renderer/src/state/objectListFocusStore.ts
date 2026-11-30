import { useSelector } from "@tanstack/react-store";
import { sessionStore, type Update, withField } from "./appSession.js";

export interface ObjectListFocusState {
	focusedRowId?: string;
	navigationRowId?: string;
	selectionAnchorRowId?: string;
}

const INITIAL_OBJECT_LIST_FOCUS_STATE: ObjectListFocusState = {};

export const objectListFocusStore = sessionStore(INITIAL_OBJECT_LIST_FOCUS_STATE, (store) => ({
	reset(): void {
		store.setState(() => INITIAL_OBJECT_LIST_FOCUS_STATE);
	},
	setField<K extends keyof ObjectListFocusState>(key: K, update: Update<ObjectListFocusState[K]>): void {
		store.setState((state) => withField(state, key, update));
	},
	setFocusedRowId(update: Update<string | undefined>): void {
		store.setState((state) => {
			const focused = withField(state, "focusedRowId", update);
			return withField(focused, "navigationRowId", focused.focusedRowId ?? focused.navigationRowId);
		});
	},
}));

export function setFocusedRowId(update: Update<string | undefined>): void {
	objectListFocusStore.actions.setFocusedRowId(update);
}

export function setNavigationRowId(update: Update<string | undefined>): void {
	objectListFocusStore.actions.setField("navigationRowId", update);
}

export function setSelectionAnchorRowId(update: Update<string | undefined>): void {
	objectListFocusStore.actions.setField("selectionAnchorRowId", update);
}

export function resetObjectListFocus(): void {
	objectListFocusStore.actions.reset();
}

export function getFocusedRowId(): string | undefined {
	return objectListFocusStore.state.focusedRowId;
}

export function getNavigationRowId(): string | undefined {
	return objectListFocusStore.state.navigationRowId;
}

export function getSelectionAnchorRowId(): string | undefined {
	return objectListFocusStore.state.selectionAnchorRowId;
}

export function useNavigationRowId(): string | undefined {
	return useSelector(objectListFocusStore, (state) => state.navigationRowId);
}
