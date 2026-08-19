import { describe, expect, it } from "vitest";
import {
  bucketNewTabFailedObjectPage,
  openingBucketNewTabObjectPage,
  staleBucketNewTabObjectPage,
} from "./sidebarBucketOpenObjectPageState.js";
import { objectPage } from "./sidebarBucketOpenStateTestHelpers.js";

describe("sidebar bucket open object-page state", () => {
  it("builds bucket new-tab failure and stale object-page states", () => {
    const failedPage = objectPage();
    const openingPage = objectPage();
    const stalePage = objectPage();

    expect(openingBucketNewTabObjectPage(openingPage, "logs")).toEqual({
      ...openingPage,
      status: "Opening s3://logs/ in a new tab.",
    });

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
