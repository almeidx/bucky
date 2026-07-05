import {
  bucketListStore,
  type BucketArrayUpdater,
  type BucketListNoticeUpdater,
} from "./bucketListStoreCore.js";

export function resetBucketList(): void {
  bucketListStore.actions.resetBucketList();
}

export function setBucketListNotice(update: BucketListNoticeUpdater): void {
  bucketListStore.actions.setBucketListNotice(update);
}

export function setBuckets(update: BucketArrayUpdater): void {
  bucketListStore.actions.setBuckets(update);
}
