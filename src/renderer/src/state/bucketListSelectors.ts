import { useSelector } from "@tanstack/react-store";
import type { BucketSummary } from "../../../shared/types.js";
import {
  bucketListStore,
  type BucketListNotice,
  type BucketListState,
} from "./bucketListStoreCore.js";

export function useBucketListState(): BucketListState {
  return useSelector(bucketListStore);
}

export function useBucketListNotice(): BucketListNotice | undefined {
  return useSelector(bucketListStore, (state) => state.bucketListNotice);
}

export function useBuckets(): BucketSummary[] {
  return useSelector(bucketListStore, (state) => state.buckets);
}
