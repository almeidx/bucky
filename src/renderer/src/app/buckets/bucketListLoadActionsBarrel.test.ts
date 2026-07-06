import { describe, expect, it } from "vitest";
import { createBucketListLoadActions } from "./bucketListLoadActions.js";
import { createBucketListLoadActions as createBucketListLoadActionsSource } from "./bucketListLoadActionFactory.js";

describe("bucketListLoadActions barrel", () => {
  it("re-exports the bucket list load action factory", () => {
    expect(createBucketListLoadActions).toBe(createBucketListLoadActionsSource);
  });
});
