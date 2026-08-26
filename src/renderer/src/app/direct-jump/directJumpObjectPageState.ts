import { formatCount } from "../../../../shared/modelFormatting.js";
import type { ListPrefixResult } from "../../../../shared/types.js";
import { userActionErrorMessage } from "../state/appErrorState.js";
import { DIRECT_JUMP_RESOLVING_STATUS, type ObjectPageState } from "../../state/objectPageStore.js";

export const STALE_DIRECT_JUMP_STATUS = "Path context changed. Submit the path again to continue.";

export function directJumpObjectPageForRows(
  rows: ListPrefixResult,
  reachedCeiling: boolean,
): ObjectPageState {
  const status = reachedCeiling
    ? `Loaded ${formatCount(rows.rows.length)} rows; row soft ceiling reached.`
    : rows.statusMessage;
  return {
    rows: rows.rows,
    continuationToken: rows.continuationToken,
    continuationMessage: rows.isTruncated ? status : undefined,
    continuationStatus: reachedCeiling ? "row-ceiling" : undefined,
    isTruncated: rows.isTruncated,
    loading: false,
    status,
    fullyLoaded: !rows.isTruncated,
  };
}

export function resolvingDirectJumpObjectPage(
  current: ObjectPageState,
  feedbackTarget: "field" | "page" = "page",
  submittedValue?: string,
): ObjectPageState {
  return {
    ...current,
    continuationMessage: undefined,
    continuationStatus: undefined,
    directJumpFeedback: feedbackTarget,
    directJumpFieldError: undefined,
    directJumpPreviousStatus: current.directJumpFeedback
      ? current.directJumpPreviousStatus
      : current.status,
    directJumpSubmittedValue: feedbackTarget === "field" ? submittedValue : undefined,
    loading: true,
    status: DIRECT_JUMP_RESOLVING_STATUS,
  };
}

export function resolvedDirectJumpObjectPage(current: ObjectPageState): ObjectPageState {
  const {
    directJumpFeedback: _,
    directJumpFieldError: __,
    directJumpPreviousStatus,
    directJumpSubmittedValue: ___,
    ...page
  } = current;
  return {
    ...page,
    loading: false,
    status: directJumpPreviousStatus ?? current.status,
  };
}

export function failedDirectJumpObjectPage(
  status: string,
  fieldLocal: boolean,
): (current: ObjectPageState) => ObjectPageState {
  return (current) => {
    const page = resolvedDirectJumpObjectPage(current);
    return fieldLocal
      ? {
          ...page,
          directJumpFeedback: "field",
          directJumpFieldError: status,
          directJumpPreviousStatus: current.directJumpPreviousStatus,
          directJumpSubmittedValue: current.directJumpSubmittedValue,
        }
      : { ...page, status };
  };
}

export function failedDirectJumpTabUpdateObjectPage(
  error: unknown,
  fieldLocal: boolean,
): (current: ObjectPageState) => ObjectPageState {
  return failedDirectJumpObjectPage(directJumpTabUpdateFailureMessage(error), fieldLocal);
}

export function directJumpTabUpdateFailureMessage(error: unknown): string {
  return `Path update failed: ${userActionErrorMessage(error)}`;
}

export function staleDirectJumpObjectPage(current: ObjectPageState): ObjectPageState {
  const {
    directJumpFeedback: _,
    directJumpFieldError: __,
    directJumpPreviousStatus: ___,
    directJumpSubmittedValue: ____,
    ...page
  } = current;
  return {
    ...page,
    loading: false,
    status: STALE_DIRECT_JUMP_STATUS,
  };
}

export function isResolvingDirectJumpObjectPage(
  page: Pick<ObjectPageState, "directJumpFeedback" | "loading" | "status">,
): boolean {
  return Boolean(
    page.directJumpFeedback && page.loading && page.status === DIRECT_JUMP_RESOLVING_STATUS,
  );
}

export function isResolvingFieldDirectJumpObjectPage(
  page: Pick<ObjectPageState, "directJumpFeedback" | "loading" | "status">,
): boolean {
  return page.directJumpFeedback === "field" && isResolvingDirectJumpObjectPage(page);
}
