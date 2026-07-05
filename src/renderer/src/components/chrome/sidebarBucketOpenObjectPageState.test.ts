import { describe, expect, it } from "vitest";
import {
  bucketNewTabFailedObjectPage,
  staleBucketNewTabObjectPage,
} from "./sidebarBucketOpenObjectPageState.js";
import { objectPage } from "./sidebarBucketOpenStateTestHelpers.js";

describe("sidebar bucket open object-page state", () => {
  it("builds bucket new-tab failure and stale object-page states", () => {
    const failedPage = objectPage();
    const stalePage = objectPage();

    expect(bucketNewTabFailedObjectPage(failedPage, new Error("State store unavailable."))).toEqual(
      {
        ...failedPage,
        status: "Open bucket in new tab failed: State store unavailable.",
      },
    );
    expect(staleBucketNewTabObjectPage(stalePage)).toEqual({
      ...stalePage,
      loading: false,
      status: "Tab activation changed. Select the tab again to load it.",
    });
  });
});
