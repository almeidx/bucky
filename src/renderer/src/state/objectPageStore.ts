import { createStore, useSelector } from "@tanstack/react-store";
import type { ObjectRow } from "../../../shared/types.js";

export interface ObjectPageState {
  rows: ObjectRow[];
  continuationToken?: string;
  continuationMessage?: string;
  continuationStatus?: "failed" | "row-ceiling";
  isTruncated: boolean;
  loading: boolean;
  status: string;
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
