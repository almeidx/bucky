import { describe, expect, it } from "vitest";
import {
  failedViewStateObjectPage,
  staleViewStateObjectPage,
  STALE_VIEW_STATE_STATUS,
} from "./viewStateObjectPageState.js";

describe("viewStateObjectPageState", () => {
  it("marks stale view-state actions as not loading with the default status", () => {
    expect(staleViewStateObjectPage(objectPage())).toEqual({
      ...objectPage(),
      loading: false,
      status: STALE_VIEW_STATE_STATUS,
    });
  });

  it("allows callers to provide a narrower stale status", () => {
    expect(staleViewStateObjectPage(objectPage(), "Selection changed.")).toEqual({
      ...objectPage(),
      loading: false,
      status: "Selection changed.",
    });
  });

  it("labels still-active view-state failures", () => {
    expect(
      failedViewStateObjectPage(objectPage(), "Filter update failed", new Error("Closed.")),
    ).toMatchObject({
      loading: true,
      status: "Filter update failed: Closed.",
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
