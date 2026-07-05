import { createStore } from "@tanstack/react-store";
import { INITIAL_DIALOG_STATE } from "./dialogState.js";
import type { DialogState, DialogStateUpdater } from "./dialogState.js";

export const dialogStore = createStore(INITIAL_DIALOG_STATE as DialogState, (store) => ({
  setDialog(update: DialogStateUpdater): void {
    store.setState((current) => (typeof update === "function" ? update(current) : update));
  },
  resetDialog(): void {
    store.setState(() => INITIAL_DIALOG_STATE);
  },
}));
