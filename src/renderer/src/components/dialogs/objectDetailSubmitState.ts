import type { PresignResult } from "../../../../shared/types.js";
import { normalizedProviderError } from "../../app/state/appErrorState.js";
import type { DialogSource } from "../../state/dialogSources.js";
import type { DialogState } from "../../state/dialogStore.js";
import { isSameDialogSource } from "../../state/dialogSourceBaseComparisons.js";
import {
  boundedPresignExpiry,
  normalizePresignFilename,
  type PresignSubmitContext,
} from "./presignSubmitPlanning.js";
export {
  closeCompletedMetadataSubmitDialog,
  closeStaleMetadataSubmitDialog,
  isMetadataSubmitStale,
  METADATA_SUBMIT_STALE_STATUS,
  metadataSubmitFailureStatus,
  planMetadataSubmit,
} from "./metadataSubmitState.js";
export {
  PRESIGN_SUBMIT_STALE_STATUS,
  isPresignSubmitStale,
  planPresignSubmit,
} from "./presignSubmitPlanning.js";
export {
  closeCompletedTagSubmitDialog,
  closeStaleTagSubmitDialog,
  isTagSubmitStale,
  planTagSubmit,
  TAG_SUBMIT_STALE_STATUS,
  tagSubmitFailureStatus,
} from "./tagSubmitState.js";
export type { TagSubmitIdentity } from "./tagSubmitState.js";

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
  return presignSubmitContextOwnsDialog(current, context)
    ? { ...current, error: undefined, result }
    : current;
}

export function applyPresignSubmitFailure(
  current: DialogState,
  context: PresignSubmitContext,
): DialogState {
  return presignSubmitContextOwnsDialog(current, context)
    ? { ...current, result: undefined }
    : current;
}

export function beginPresignSubmit(
  current: DialogState,
  context: PresignSubmitContext,
): DialogState {
  return current.kind === "presign" &&
    isSameDialogSource(current.source, context.source) &&
    current.key === context.key &&
    boundedPresignExpiry(current.expires) === context.expires &&
    normalizePresignFilename(current.filename) === context.filename
    ? {
        ...current,
        error: undefined,
        requestRevision: context.requestRevision,
        result: undefined,
      }
    : current;
}

export function presignSubmitContextOwnsDialog(
  current: DialogState,
  context: PresignSubmitContext,
): current is Extract<DialogState, { kind: "presign" }> {
  return (
    current.kind === "presign" &&
    isSameDialogSource(current.source, context.source) &&
    current.key === context.key &&
    boundedPresignExpiry(current.expires) === context.expires &&
    normalizePresignFilename(current.filename) === context.filename &&
    current.requestRevision === context.requestRevision
  );
}

export function presignSubmitFailureStatus(error: unknown): string {
  return (
    normalizedProviderError(error)?.message ??
    (error instanceof Error ? error.message : "Presigned URL generation failed.")
  );
}
