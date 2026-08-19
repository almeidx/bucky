import { createStore, useSelector } from "@tanstack/react-store";
import { type ConnectionId, type TabId } from "../../../shared/types.js";

export interface OpeningBucketTarget {
  bucket: string;
  connectionId: ConnectionId;
  tabId: TabId;
}

export interface AppUiState {
  draggingUpload: boolean;
  openingBucket?: OpeningBucketTarget;
  startupError?: string;
  switchingConnectionId?: ConnectionId;
  testingConnectionId?: ConnectionId;
}

export type BooleanUpdater = boolean | ((current: boolean) => boolean);
export type OptionalStringUpdater =
  | string
  | undefined
  | ((current: string | undefined) => string | undefined);
export type OptionalConnectionUpdater =
  | ConnectionId
  | undefined
  | ((current: ConnectionId | undefined) => ConnectionId | undefined);
export type OptionalOpeningBucketUpdater =
  | OpeningBucketTarget
  | undefined
  | ((current: OpeningBucketTarget | undefined) => OpeningBucketTarget | undefined);

export const INITIAL_APP_UI_STATE: AppUiState = {
  draggingUpload: false,
};

export const appUiStore = createStore(INITIAL_APP_UI_STATE, (store) => ({
  resetAppUi(): void {
    store.setState(() => INITIAL_APP_UI_STATE);
  },
  setDraggingUpload(update: BooleanUpdater): void {
    store.setState((state) => {
      const draggingUpload = typeof update === "function" ? update(state.draggingUpload) : update;
      return draggingUpload === state.draggingUpload ? state : { ...state, draggingUpload };
    });
  },
  setOpeningBucket(update: OptionalOpeningBucketUpdater): void {
    store.setState((state) => {
      const openingBucket = typeof update === "function" ? update(state.openingBucket) : update;
      return openingBucket === state.openingBucket ? state : { ...state, openingBucket };
    });
  },
  setStartupError(update: OptionalStringUpdater): void {
    store.setState((state) => {
      const startupError = typeof update === "function" ? update(state.startupError) : update;
      return startupError === state.startupError ? state : { ...state, startupError };
    });
  },
  setSwitchingConnectionId(update: OptionalConnectionUpdater): void {
    store.setState((state) => {
      const switchingConnectionId =
        typeof update === "function" ? update(state.switchingConnectionId) : update;
      return switchingConnectionId === state.switchingConnectionId
        ? state
        : { ...state, switchingConnectionId };
    });
  },
  setTestingConnectionId(update: OptionalConnectionUpdater): void {
    store.setState((state) => {
      const testingConnectionId =
        typeof update === "function" ? update(state.testingConnectionId) : update;
      return testingConnectionId === state.testingConnectionId
        ? state
        : { ...state, testingConnectionId };
    });
  },
}));

export function resetAppUi(): void {
  appUiStore.actions.resetAppUi();
}

export function setDraggingUpload(update: BooleanUpdater): void {
  appUiStore.actions.setDraggingUpload(update);
}

export function setOpeningBucket(update: OptionalOpeningBucketUpdater): void {
  appUiStore.actions.setOpeningBucket(update);
}

export function setStartupError(update: OptionalStringUpdater): void {
  appUiStore.actions.setStartupError(update);
}

export function setSwitchingConnectionId(update: OptionalConnectionUpdater): void {
  appUiStore.actions.setSwitchingConnectionId(update);
}

export function setTestingConnectionId(update: OptionalConnectionUpdater): void {
  appUiStore.actions.setTestingConnectionId(update);
}

export function useAppUiState(): AppUiState {
  return useSelector(appUiStore);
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
