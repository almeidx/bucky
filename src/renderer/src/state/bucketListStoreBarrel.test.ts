import { describe, expect, it } from "vitest";
import * as actions from "./bucketListStoreActions.js";
import * as selectors from "./bucketListSelectors.js";
import * as core from "./bucketListStoreCore.js";
import * as barrel from "./bucketListStore.js";

describe("bucketListStore barrel", () => {
  it("keeps core store exports wired to the split module", () => {
    expect(barrel.INITIAL_BUCKET_LIST_STATE).toBe(core.INITIAL_BUCKET_LIST_STATE);
    expect(barrel.bucketListStore).toBe(core.bucketListStore);
  });

  it("keeps action exports wired to the split module", () => {
    expect(barrel.resetBucketList).toBe(actions.resetBucketList);
    expect(barrel.setBucketListNotice).toBe(actions.setBucketListNotice);
    expect(barrel.setBuckets).toBe(actions.setBuckets);
  });

  it("keeps selector hook exports wired to the split module", () => {
    expect(barrel.useBucketListNotice).toBe(selectors.useBucketListNotice);
    expect(barrel.useBucketListState).toBe(selectors.useBucketListState);
    expect(barrel.useBuckets).toBe(selectors.useBuckets);
  });
});
