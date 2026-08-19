import { createStore, useSelector } from "@tanstack/react-store";
import { type BucketSummary } from "../../../shared/types.js";

export interface BucketListNotice {
  kind: "loading" | "error";
  message: string;
  recovery?: string;
  refreshing?: boolean;
  title?: string;
}

export interface BucketListState {
  bucketListNotice?: BucketListNotice;
  buckets: BucketSummary[];
}

export type BucketArrayUpdater = BucketSummary[] | ((current: BucketSummary[]) => BucketSummary[]);
export type BucketListNoticeUpdater =
  | BucketListNotice
  | undefined
  | ((current: BucketListNotice | undefined) => BucketListNotice | undefined);

export const INITIAL_BUCKET_LIST_STATE: BucketListState = {
  buckets: [],
};

export const bucketListStore = createStore(INITIAL_BUCKET_LIST_STATE, (store) => ({
  resetBucketList(): void {
    store.setState(() => INITIAL_BUCKET_LIST_STATE);
  },
  setBucketListNotice(update: BucketListNoticeUpdater): void {
    store.setState((state) => {
      const bucketListNotice =
        typeof update === "function" ? update(state.bucketListNotice) : update;
      return bucketListNotice === state.bucketListNotice ? state : { ...state, bucketListNotice };
    });
  },
  setBuckets(update: BucketArrayUpdater): void {
    store.setState((state) => {
      const buckets = typeof update === "function" ? update(state.buckets) : update;
      return buckets === state.buckets ? state : { ...state, buckets };
    });
  },
}));

export function resetBucketList(): void {
  bucketListStore.actions.resetBucketList();
}

export function setBucketListNotice(update: BucketListNoticeUpdater): void {
  bucketListStore.actions.setBucketListNotice(update);
}

export function setBuckets(update: BucketArrayUpdater): void {
  bucketListStore.actions.setBuckets(update);
}

export function useBucketListState(): BucketListState {
  return useSelector(bucketListStore);
}

export function useBucketListNotice(): BucketListNotice | undefined {
  return useSelector(bucketListStore, (state) => state.bucketListNotice);
}

export function useBuckets(): BucketSummary[] {
  return useSelector(bucketListStore, (state) => state.buckets);
}
