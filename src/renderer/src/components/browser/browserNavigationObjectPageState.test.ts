import { describe, expect, it } from "vitest";
import {
  failedPrefixNavigationObjectPage,
  stalePrefixNavigationObjectPage,
  STALE_PREFIX_NAVIGATION_STATUS,
} from "./browserNavigationObjectPageState.js";

describe("browserNavigationObjectPageState", () => {
  it("marks stale navigation as not loading with the shared status", () => {
    expect(stalePrefixNavigationObjectPage(objectPage())).toEqual({
      ...objectPage(),
      loading: false,
      status: STALE_PREFIX_NAVIGATION_STATUS,
    });
  });

  it("labels still-active navigation failures", () => {
    expect(
      failedPrefixNavigationObjectPage(
        objectPage(),
        "Navigation update failed",
        new Error("State store unavailable."),
      ),
    ).toMatchObject({
      loading: true,
      status: "Navigation update failed: State store unavailable.",
    });
  });
});

function objectPage() {
  return {
    rows: [],
    isTruncated: false,
    loading: true,
    status: "Ready.",
    fullyLoaded: false,
  };
}
