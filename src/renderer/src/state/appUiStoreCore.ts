import { createStore } from "@tanstack/react-store";
import type { ConnectionId } from "../../../shared/types.js";

export interface AppUiState {
  draggingUpload: boolean;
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
