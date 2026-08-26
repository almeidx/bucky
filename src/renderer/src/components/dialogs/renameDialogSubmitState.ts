import type { DialogState } from "../../state/dialogStore.js";
import {
  singleObjectRenameDestinationKey,
  singleObjectRenameNameError,
  singleObjectRenameRow,
} from "./singleObjectRenameState.js";

export function isRenameDisabled(dialog: Extract<DialogState, { kind: "rename" }>): boolean {
  const singleObject = singleObjectRenameRow(dialog);
  if (singleObject) {
    const nextName = dialog.singleObjectName ?? "";
    return (
      singleObjectRenameNameError(dialog, nextName) !== undefined ||
      ((dialog.destinationBucket || dialog.source.bucket) === dialog.source.bucket &&
        singleObjectRenameDestinationKey(dialog, singleObject) === singleObject.key)
    );
  }
  return Boolean(dialog.typedValue && dialog.typed !== dialog.typedValue);
}
