import { useSelector } from "@tanstack/react-store";
import type { BucketSummary } from "../../../shared/types.js";
import { sessionStore, type Update, withField } from "./appSession.js";

export interface BucketListNotice {
	kind: "loading" | "error";
	message: string;
	recovery?: string;
	refreshing?: boolean;
	title?: string;
}

interface BucketListState {
	bucketListNotice?: BucketListNotice;
	buckets: BucketSummary[];
}

const INITIAL_BUCKET_LIST_STATE: BucketListState = {
	buckets: [],
};

export const bucketListStore = sessionStore(INITIAL_BUCKET_LIST_STATE, (store) => ({
	reset(): void {
		store.setState(() => INITIAL_BUCKET_LIST_STATE);
	},
	setField<K extends keyof BucketListState>(key: K, update: Update<BucketListState[K]>): void {
		store.setState((state) => withField(state, key, update));
	},
}));

export function resetBucketList(): void {
	bucketListStore.actions.reset();
}

export function setBucketListNotice(update: Update<BucketListNotice | undefined>): void {
	bucketListStore.actions.setField("bucketListNotice", update);
}

export function setBuckets(update: Update<BucketSummary[]>): void {
	bucketListStore.actions.setField("buckets", update);
}

export function useBucketListNotice(): BucketListNotice | undefined {
	return useSelector(bucketListStore, (state) => state.bucketListNotice);
}

export function useBuckets(): BucketSummary[] {
	return useSelector(bucketListStore, (state) => state.buckets);
}
