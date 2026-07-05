import { useSelector } from "@tanstack/react-store";
import type { DialogState } from "./dialogState.js";
import { dialogStore } from "./dialogStoreCore.js";

export function useDialogState(): DialogState {
  return useSelector(dialogStore);
}
