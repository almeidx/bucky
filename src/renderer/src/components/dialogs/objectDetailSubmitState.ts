import { type PresignResult } from "../../../../shared/types.js";
import { normalizedProviderError } from "../../app/state/appErrorState.js";
import { type DialogSource } from "../../state/dialogSources.js";
import { type DialogState } from "../../state/dialogStore.js";
import { isSameDialogSource } from "../../utils/appHelpers.js";
import { type PresignSubmitContext } from "./presignSubmitPlanning.js";
export {
  closeCompletedMetadataSubmitDialog,
  closeStaleMetadataSubmitDialog,
  isMetadataSubmitStale,
  METADATA_SUBMIT_STALE_STATUS,
  metadataSubmitFailureStatus,
  planMetadataSubmit,
} from "./metadataSubmitState.js";
export type { MetadataSubmitPlan, MetadataSubmitRequest } from "./metadataSubmitState.js";
export {
  PRESIGN_SUBMIT_STALE_STATUS,
  isPresignSubmitStale,
  planPresignSubmit,
} from "./presignSubmitPlanning.js";
export {
  type PresignSubmitContext,
  type PresignSubmitPlan,
  type PresignSubmitRequest,
} from "./presignSubmitPlanning.js";
export {
  closeCompletedTagSubmitDialog,
  closeStaleTagSubmitDialog,
  isTagSubmitStale,
  planTagSubmit,
  TAG_SUBMIT_STALE_STATUS,
  tagSubmitFailureStatus,
} from "./tagSubmitState.js";
export type { TagSubmitIdentity, TagSubmitPlan, TagSubmitRequest } from "./tagSubmitState.js";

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

export function presignSubmitFailureStatus(error: unknown): string {
  return (
    normalizedProviderError(error)?.message ??
    (error instanceof Error ? error.message : "Presigned URL generation failed.")
  );
}
