import type { ObjectPageState } from "../../state/objectPageStore.js";

export const STALE_REGION_ADOPTION_STATUS =
  "Bucket region selection changed. Repeat the region adoption to continue.";

export function regionAdoptionSaveFailureObjectPage(
  current: ObjectPageState,
  message: string,
): ObjectPageState {
  return {
    ...current,
    status: `Bucket region save failed: ${message}`,
  };
}

export function staleRegionAdoptionObjectPage(current: ObjectPageState): ObjectPageState {
  return { ...current, status: STALE_REGION_ADOPTION_STATUS };
}
