import type { DialogState } from "../../state/dialogStore.js";

export function isConfirmDeleteDisabled(
  dialog: Extract<DialogState, { kind: "confirm-delete" }>,
): boolean {
  return (
    dialog.versioningStatus === "checking" ||
    (dialog.plan.level === "typed" && dialog.typed !== dialog.plan.typedValue)
  );
}

export function isDeleteBucketDisabled(
  dialog: Extract<DialogState, { kind: "confirm-delete-bucket" }>,
): boolean {
  return dialog.typed !== dialog.bucket.name;
}
