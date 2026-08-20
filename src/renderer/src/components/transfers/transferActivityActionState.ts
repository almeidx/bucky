import { userActionErrorMessage } from "../../app/state/appErrorState.js";
import type { ObjectPageState } from "../../state/objectPageStore.js";

export type TransferActivityActionLabel =
  | "Cancel operation"
  | "Cancel transfer"
  | "Copy local path"
  | "Open local path"
  | "Retry operation"
  | "Retry transfer"
  | "Reveal local path";

export function transferActivityActionFailedStatus(
  label: TransferActivityActionLabel,
  error: unknown,
): string {
  return `${label} failed: ${userActionErrorMessage(error)}`;
}

export function transferActivityActionFailedObjectPage(
  current: ObjectPageState,
  label: TransferActivityActionLabel,
  error: unknown,
): ObjectPageState {
  return {
    ...current,
    status: transferActivityActionFailedStatus(label, error),
  };
}
