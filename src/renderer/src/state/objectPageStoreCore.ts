import { createStore } from "@tanstack/react-store";
import type { ObjectRow } from "../../../shared/types.js";

export interface ObjectPageState {
  rows: ObjectRow[];
  continuationToken?: string;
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
