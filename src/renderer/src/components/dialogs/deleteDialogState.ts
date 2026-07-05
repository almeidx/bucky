import type { KeyboardEvent } from "react";
import type { DialogState } from "../../state/dialogStore.js";

export function isConfirmDeleteDisabled(
  dialog: Extract<DialogState, { kind: "confirm-delete" }>,
): boolean {
  return dialog.plan.level === "typed" && dialog.typed !== dialog.plan.typedValue;
}

export function isDeleteBucketDisabled(
  dialog: Extract<DialogState, { kind: "confirm-delete-bucket" }>,
): boolean {
  return dialog.typed !== dialog.bucket.name;
}

export function isDialogSubmitEvent(event: DialogSubmitEvent): boolean {
  return (
    event.key === "Enter" && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey
  );
}

type DialogSubmitEvent = Pick<
  KeyboardEvent<HTMLInputElement>,
  "altKey" | "ctrlKey" | "key" | "metaKey" | "shiftKey"
>;
