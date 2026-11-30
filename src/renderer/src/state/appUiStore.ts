import { useSelector } from "@tanstack/react-store";
import type { ConnectionId, TabId } from "../../../shared/types.js";
import { sessionStore, type Update, withField } from "./appSession.js";

export interface OpeningBucketTarget {
	bucket: string;
	connectionId: ConnectionId;
	tabId: TabId;
}

interface AppUiState {
	draggingUpload: boolean;
	openingBucket?: OpeningBucketTarget;
	startupError?: string;
	switchingConnectionId?: ConnectionId;
	testingConnectionId?: ConnectionId;
}

const INITIAL_APP_UI_STATE: AppUiState = {
	draggingUpload: false,
};

export const appUiStore = sessionStore(INITIAL_APP_UI_STATE, (store) => ({
	reset(): void {
		store.setState(() => INITIAL_APP_UI_STATE);
	},
	setField<K extends keyof AppUiState>(key: K, update: Update<AppUiState[K]>): void {
		store.setState((state) => withField(state, key, update));
	},
}));

export function resetAppUi(): void {
	appUiStore.actions.reset();
}

export function setDraggingUpload(update: Update<boolean>): void {
	appUiStore.actions.setField("draggingUpload", update);
}

export function setOpeningBucket(update: Update<OpeningBucketTarget | undefined>): void {
	appUiStore.actions.setField("openingBucket", update);
}

export function setStartupError(update: Update<string | undefined>): void {
	appUiStore.actions.setField("startupError", update);
}

export function setSwitchingConnectionId(update: Update<ConnectionId | undefined>): void {
	appUiStore.actions.setField("switchingConnectionId", update);
}

export function setTestingConnectionId(update: Update<ConnectionId | undefined>): void {
	appUiStore.actions.setField("testingConnectionId", update);
}

export function useDraggingUpload(): boolean {
	return useSelector(appUiStore, (state) => state.draggingUpload);
}

export function useOpeningBucket(): OpeningBucketTarget | undefined {
	return useSelector(appUiStore, (state) => state.openingBucket);
}

export function useStartupError(): string | undefined {
	return useSelector(appUiStore, (state) => state.startupError);
}

export function useSwitchingConnectionId(): ConnectionId | undefined {
	return useSelector(appUiStore, (state) => state.switchingConnectionId);
}

export function useTestingConnectionId(): ConnectionId | undefined {
	return useSelector(appUiStore, (state) => state.testingConnectionId);
}
