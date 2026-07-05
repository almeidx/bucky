import type { HeadObjectDetails, PreviewResult } from "../../../shared/types.js";
import { objectDetailsStore, type ObjectDetailsUpdater } from "./objectDetailsStoreCore.js";

export function resetObjectDetails(): void {
  objectDetailsStore.actions.resetObjectDetails();
}

export function setInspector(update: ObjectDetailsUpdater<HeadObjectDetails>): void {
  objectDetailsStore.actions.setInspector(update);
}

export function setPreview(update: ObjectDetailsUpdater<PreviewResult>): void {
  objectDetailsStore.actions.setPreview(update);
}
