import { createStore, useSelector } from "@tanstack/react-store";
import type { HeadObjectDetails, PreviewResult } from "../../../shared/types.js";

export interface ObjectDetailsState {
  inspector?: HeadObjectDetails;
  preview?: PreviewResult;
}

export type ObjectDetailsUpdater<T extends object> =
  | T
  | undefined
  | ((current: T | undefined) => T | undefined);

export const INITIAL_OBJECT_DETAILS_STATE: ObjectDetailsState = {};

export const objectDetailsStore = createStore(INITIAL_OBJECT_DETAILS_STATE, (store) => ({
  resetObjectDetails(): void {
    store.setState(() => INITIAL_OBJECT_DETAILS_STATE);
  },
  setInspector(update: ObjectDetailsUpdater<HeadObjectDetails>): void {
    store.setState((state) => {
      const inspector = resolveObjectDetailsUpdate(state.inspector, update);
      return inspector === state.inspector ? state : { ...state, inspector };
    });
  },
  setPreview(update: ObjectDetailsUpdater<PreviewResult>): void {
    store.setState((state) => {
      const preview = resolveObjectDetailsUpdate(state.preview, update);
      return preview === state.preview ? state : { ...state, preview };
    });
  },
}));

function resolveObjectDetailsUpdate<T extends object>(
  current: T | undefined,
  update: ObjectDetailsUpdater<T>,
): T | undefined {
  return typeof update === "function" ? update(current) : update;
}

export function resetObjectDetails(): void {
  objectDetailsStore.actions.resetObjectDetails();
}

export function setInspector(update: ObjectDetailsUpdater<HeadObjectDetails>): void {
  objectDetailsStore.actions.setInspector(update);
}

export function setPreview(update: ObjectDetailsUpdater<PreviewResult>): void {
  objectDetailsStore.actions.setPreview(update);
}

export function useObjectDetailsState(): ObjectDetailsState {
  return useSelector(objectDetailsStore);
}

export function getInspectorDetails(): HeadObjectDetails | undefined {
  return objectDetailsStore.state.inspector;
}

export function useInspectorDetails(): HeadObjectDetails | undefined {
  return useSelector(objectDetailsStore, (state) => state.inspector);
}

export function useObjectPreview(): PreviewResult | undefined {
  return useSelector(objectDetailsStore, (state) => state.preview);
}

export function isObjectPreviewOpen(): boolean {
  return Boolean(objectDetailsStore.state.preview);
}

export function useObjectPreviewOpen(): boolean {
  return useSelector(objectDetailsStore, (state) => Boolean(state.preview));
}
