import type {
  BrowseTabState,
  BucketSummary,
  NormalizedError,
} from "../../../../../shared/types.js";
import {
  normalizedProviderError,
  objectDetailsErrorMarksBucketError,
} from "../../../app/state/appErrorState.js";
import { isActiveDialogSource } from "../../../state/dialogSourceActiveGuards.js";
import type { DialogSource } from "../../../state/dialogSources.js";
import type { ObjectPageState } from "../../../state/objectPageStore.js";

export function isObjectDetailsLoadSourceActive(
  activeTab: BrowseTabState | undefined,
  expectedSource: DialogSource | undefined,
): boolean {
  return !expectedSource || isActiveDialogSource(activeTab, expectedSource);
}

export function objectDetailsLoadErrorBucketStatus(
  error: unknown,
): { status: BucketSummary["status"]; error: NormalizedError } | undefined {
  const normalized = normalizedProviderError(error);
  return normalized && objectDetailsErrorMarksBucketError(normalized)
    ? { status: "error", error: normalized }
    : undefined;
}

export function objectDetailsLoadFailureStatus(error: unknown): string {
  return (
    normalizedProviderError(error)?.message ??
    (error instanceof Error ? error.message : "Object details failed.")
  );
}

export function objectDetailsLoadFailedObjectPage(
  current: ObjectPageState,
  error: unknown,
): ObjectPageState {
  return {
    ...current,
    loading: false,
    status: objectDetailsLoadFailureStatus(error),
  };
}
