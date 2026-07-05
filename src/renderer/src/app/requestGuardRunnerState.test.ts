import { describe, expect, it } from "vitest";
import { createRequestGuardHarness } from "./requestGuardRunnerTestHarness.js";

describe("requestGuardRunner state", () => {
  it("marks page-list requests as canceling and ignores stale finishes", () => {
    const harness = createRequestGuardHarness();
    const firstPageList = harness.guards.beginPageListRequest("refresh");

    harness.guards.cancelPageListRequest();

    expect(harness.pageListRequest).toMatchObject({
      canceling: true,
      requestId: firstPageList.requestId,
    });

    const secondPageList = harness.guards.beginPageListRequest("prefetch");

    harness.guards.finishPageListRequest(firstPageList);

    expect(harness.pageListRequest).toMatchObject({
      canceling: false,
      requestId: secondPageList.requestId,
    });
  });

  it("marks load-all requests as canceling and ignores stale finishes", () => {
    const harness = createRequestGuardHarness();
    const firstLoadAll = harness.guards.beginLoadAllRequest(3);

    harness.guards.setLoadAllPageRequest(firstLoadAll, "load-all-1", 3);
    harness.guards.cancelLoadAllRequest();

    expect(harness.loadAllRequest).toEqual({
      canceling: true,
      loadedCount: 3,
      requestId: "load-all-1",
    });

    const secondLoadAll = harness.guards.beginLoadAllRequest(5);

    harness.guards.setLoadAllPageRequest(secondLoadAll, "load-all-2", 5);
    harness.guards.finishLoadAllRequest(firstLoadAll);

    expect(harness.loadAllRequest).toEqual({
      canceling: false,
      loadedCount: 5,
      requestId: "load-all-2",
    });
  });

  it("clears prefetch continuation on page-list invalidation", () => {
    const harness = createRequestGuardHarness();

    harness.guards.setPrefetchContinuation("token-1");
    expect(harness.guards.isPrefetchContinuationActive("token-1")).toBe(true);

    harness.guards.invalidatePageListRequest();

    expect(harness.guards.isPrefetchContinuationActive("token-1")).toBe(false);
  });
});
