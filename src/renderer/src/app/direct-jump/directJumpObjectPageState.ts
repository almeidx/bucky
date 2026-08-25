import { formatCount } from "../../../../shared/modelFormatting.js";
import type { ListPrefixResult } from "../../../../shared/types.js";
import { userActionErrorMessage } from "../state/appErrorState.js";
import type { ObjectPageState } from "../../state/objectPageStore.js";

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

export function resolvingDirectJumpObjectPage(current: ObjectPageState): ObjectPageState {
  return {
    ...current,
    continuationMessage: undefined,
    continuationStatus: undefined,
    loading: true,
    status: "Resolving path.",
  };
}

export function resolvedDirectJumpObjectPage(current: ObjectPageState): ObjectPageState {
  return {
    ...current,
    loading: false,
    status: "Path resolved.",
  };
}

export function failedDirectJumpObjectPage(
  status: string,
): (current: ObjectPageState) => ObjectPageState {
  return (current) => ({
    ...current,
    loading: false,
    status,
  });
}

export function failedDirectJumpTabUpdateObjectPage(
  error: unknown,
): (current: ObjectPageState) => ObjectPageState {
  return failedDirectJumpObjectPage(`Path update failed: ${userActionErrorMessage(error)}`);
}

export function staleDirectJumpObjectPage(current: ObjectPageState): ObjectPageState {
  return {
    ...current,
    loading: false,
    status: STALE_DIRECT_JUMP_STATUS,
  };
}
