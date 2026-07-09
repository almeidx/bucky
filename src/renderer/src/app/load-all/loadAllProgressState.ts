import { formatCount } from "../../../../shared/model.js";
import type { ObjectPageState } from "../../state/objectPageStore.js";
import type { LoadAllFailureSnapshot, LoadAllProgressSnapshot } from "./loadAllPageSnapshots.js";

export function loadAllProgressObjectPage({
  continuationToken,
  isTruncated,
  rows,
  statusMessage,
}: LoadAllProgressSnapshot): ObjectPageState {
  return {
    rows,
    continuationToken,
    isTruncated,
    loading: Boolean(continuationToken),
    status: continuationToken
      ? `Loading all rows (${formatCount(rows.length)} loaded).`
      : statusMessage,
    fullyLoaded: !isTruncated,
  };
}

export function failedLoadAllObjectPage({
  continuationToken,
  isTruncated,
  rows,
  status,
}: LoadAllFailureSnapshot): ObjectPageState {
  return {
    rows,
    continuationToken,
    isTruncated,
    loading: false,
    status: status ?? "Load all failed.",
    fullyLoaded: !isTruncated,
  };
}
