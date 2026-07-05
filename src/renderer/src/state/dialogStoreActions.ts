import { dialogStore } from "./dialogStoreCore.js";
import type { DialogStateUpdater } from "./dialogState.js";

export function setDialog(update: DialogStateUpdater): void {
  dialogStore.actions.setDialog(update);
}

export function resetDialog(): void {
  dialogStore.actions.resetDialog();
}
