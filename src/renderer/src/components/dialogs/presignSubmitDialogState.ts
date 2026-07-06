import type { PresignResult } from "../../../../shared/types.js";
import { isSameDialogSource } from "../../utils/appHelpers.js";
import type { DialogSource } from "../../state/dialogSources.js";
import type { DialogState } from "../../state/dialogStore.js";
import type { PresignSubmitContext } from "./presignSubmitPlanning.js";

export function closeStalePresignSubmitDialog(
  current: DialogState,
  source: DialogSource,
): DialogState {
  return current.kind === "presign" && isSameDialogSource(current.source, source)
    ? { kind: "none" }
    : current;
}

export function applyPresignSubmitResult(
  current: DialogState,
  context: PresignSubmitContext,
  result: PresignResult,
): DialogState {
  return current.kind === "presign" &&
    isSameDialogSource(current.source, context.source) &&
    current.key === context.key
    ? { ...current, expires: context.expires, result }
    : current;
}

export function applyPresignSubmitFailure(
  current: DialogState,
  context: PresignSubmitContext,
): DialogState {
  return current.kind === "presign" &&
    isSameDialogSource(current.source, context.source) &&
    current.key === context.key
    ? { ...current, expires: context.expires }
    : current;
}
