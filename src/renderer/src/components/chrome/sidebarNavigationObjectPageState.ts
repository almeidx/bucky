import { userActionErrorMessage } from "../../app/state/appErrorState.js";
import type { ObjectPageState } from "../../state/objectPageStore.js";

const BUCKET_SELECTION_CHANGED_STATUS =
  "Bucket selection changed. Select the bucket again to open it.";
const CONNECTION_SELECTION_CHANGED_STATUS =
  "Connection selection changed. Select the connection again to open it.";

export function bucketSelectionRetryStatus(status: string): string | undefined {
  return status.startsWith("Bucket selection failed:") || status === BUCKET_SELECTION_CHANGED_STATUS
    ? status
    : undefined;
}

export function emptyConnectionSelectionObjectPage(): ObjectPageState {
  return {
    rows: [],
    isTruncated: false,
    loading: false,
    status: "Choose a bucket.",
    fullyLoaded: false,
  };
}

export function loadingBucketSelectionObjectPage(): ObjectPageState {
  return {
    rows: [],
    isTruncated: false,
    loading: true,
    status: "Loading prefix.",
    fullyLoaded: false,
  };
}

export function openingBucketSelectionObjectPage(current: ObjectPageState): ObjectPageState {
  return {
    ...current,
    loading: true,
    status: "Opening bucket.",
  };
}

export function bucketSelectionFailedObjectPage(
  current: ObjectPageState,
  error: unknown,
): ObjectPageState {
  return {
    ...current,
    loading: false,
    status: `Bucket selection failed: ${userActionErrorMessage(error)} Select the bucket again to retry.`,
  };
}

export function connectionSwitchFailedObjectPage(
  current: ObjectPageState,
  error: unknown,
): ObjectPageState {
  return {
    ...current,
    status: `Connection switch failed: ${userActionErrorMessage(error)}`,
  };
}

export function staleBucketSelectionObjectPage(current: ObjectPageState): ObjectPageState {
  return {
    ...current,
    loading: false,
    status: BUCKET_SELECTION_CHANGED_STATUS,
  };
}

export function staleConnectionSelectionObjectPage(current: ObjectPageState): ObjectPageState {
  return {
    ...current,
    loading: false,
    status: CONNECTION_SELECTION_CHANGED_STATUS,
  };
}
