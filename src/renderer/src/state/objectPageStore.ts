import { createStore, useSelector } from "@tanstack/react-store";
import type { ObjectRow } from "../../../shared/types.js";

export const DIRECT_JUMP_RESOLVING_STATUS = "Resolving path.";

export interface ObjectPageState {
  rows: ObjectRow[];
  continuationToken?: string;
  continuationMessage?: string;
  continuationStatus?: "failed" | "row-ceiling";
  directJumpFeedback?: "field" | "page";
  directJumpFieldError?: string;
  directJumpPreviousStatus?: string;
  directJumpSubmittedValue?: string;
  isTruncated: boolean;
  loading: boolean;
  status: string;
  transition?: "navigation";
  fullyLoaded: boolean;
}

export type ObjectPageUpdater = ObjectPageState | ((current: ObjectPageState) => ObjectPageState);

export const INITIAL_OBJECT_PAGE_STATE: ObjectPageState = {
  rows: [],
  isTruncated: false,
  loading: false,
  status: "No prefix loaded.",
  fullyLoaded: false,
};

export const objectPageStore = createStore(INITIAL_OBJECT_PAGE_STATE, (store) => ({
  resetObjectPage(): void {
    store.setState(() => INITIAL_OBJECT_PAGE_STATE);
  },
  setObjectPage(update: ObjectPageUpdater): void {
    store.setState((state) => {
      const page = typeof update === "function" ? update(state) : update;
      return page === state ? state : page;
    });
  },
}));

export function resetObjectPage(): void {
  objectPageStore.actions.resetObjectPage();
}

export function setObjectPage(update: ObjectPageUpdater): void {
  objectPageStore.actions.setObjectPage(update);
}

export function getObjectPage(): ObjectPageState {
  return objectPageStore.state;
}

export function useObjectPageState(): ObjectPageState {
  return useSelector(objectPageStore);
}

export function getObjectPageRows(): ObjectRow[] {
  return objectPageStore.state.rows;
}

export function useObjectPageRows(): ObjectRow[] {
  return useSelector(objectPageStore, (state) => state.rows);
}

export function useObjectPageStatus(): string {
  return useSelector(objectPageStore, (state) => state.status);
}

export function useObjectPageFullyLoaded(): boolean {
  return useSelector(objectPageStore, (state) => state.fullyLoaded);
}

export function useObjectPageIsTruncated(): boolean {
  return useSelector(objectPageStore, (state) => state.isTruncated);
}

export function useObjectPageFieldDirectJumpFeedback(): {
  error?: string;
  loading: boolean;
  submittedValue?: string;
} {
  const target = useSelector(objectPageStore, (state) => state.directJumpFeedback);
  const error = useSelector(objectPageStore, (state) => state.directJumpFieldError);
  const loading = useSelector(objectPageStore, (state) => state.loading);
  const status = useSelector(objectPageStore, (state) => state.status);
  const submittedValue = useSelector(objectPageStore, (state) => state.directJumpSubmittedValue);
  return target === "field"
    ? { error, loading: loading && status === DIRECT_JUMP_RESOLVING_STATUS, submittedValue }
    : { error: undefined, loading: false, submittedValue: undefined };
}
