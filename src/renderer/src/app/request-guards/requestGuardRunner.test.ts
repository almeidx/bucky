import { describe, expect, it } from "vitest";
import { createRequestGuardHarness } from "./requestGuardRunnerTestHarness.js";

describe("requestGuardRunner", () => {
  describe("request id sequencing", () => {
    it("exposes purpose-specific request ids from one sequence", () => {
      const harness = createRequestGuardHarness();

      expect(harness.guards.nextRequestId("preview")).toBe("preview-1");
      expect(harness.guards.nextRequestId("load-all")).toBe("load-all-2");
      expect(harness.guards.nextRequestId("preview")).toBe("preview-3");
    });
  });

  describe("cancellation", () => {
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
  });

  describe("invalidation", () => {
    it("invalidates competing requests when direct jumps begin", () => {
      const harness = createRequestGuardHarness();
      const pageList = harness.guards.beginPageListRequest("refresh");
      const loadAll = harness.guards.beginLoadAllRequest(2);
      const tabActivation = harness.guards.beginTabActivationRequest();
      const objectDetails = harness.guards.beginObjectDetailsRequest();

      expect(harness.guards.isCurrentPageListRequest(pageList)).toBe(true);
      expect(harness.guards.isCurrentLoadAllRequest(loadAll)).toBe(true);
      expect(harness.guards.isCurrentTabActivationRequest(tabActivation)).toBe(true);
      expect(harness.guards.isCurrentObjectDetailsRequest(objectDetails)).toBe(true);

      harness.guards.beginDirectJumpRequest();

      expect(harness.guards.isCurrentPageListRequest(pageList)).toBe(false);
      expect(harness.guards.isCurrentLoadAllRequest(loadAll)).toBe(false);
      expect(harness.guards.isCurrentTabActivationRequest(tabActivation)).toBe(false);
      expect(harness.guards.isCurrentObjectDetailsRequest(objectDetails)).toBe(false);
    });

    it("invalidates load-all and tab-activation work when page-list requests begin", () => {
      const harness = createRequestGuardHarness();
      const loadAll = harness.guards.beginLoadAllRequest(7);
      const tabActivation = harness.guards.beginTabActivationRequest();

      harness.guards.setLoadAllPageRequest(loadAll, "load-all-1", 7);
      const pageList = harness.guards.beginPageListRequest("refresh");

      expect(harness.guards.isCurrentLoadAllRequest(loadAll)).toBe(false);
      expect(harness.guards.isCurrentTabActivationRequest(tabActivation)).toBe(false);
      expect(harness.loadAllRequest).toBeUndefined();
      expect(harness.pageListRequest).toEqual({
        canceling: false,
        kind: "refresh",
        requestId: pageList.requestId,
      });
    });

    it("preserves only the current page-list request when a refresh is superseded", () => {
      const harness = createRequestGuardHarness();
      const startupRefresh = harness.guards.beginPageListRequest("refresh", {
        allowRefreshSupersession: true,
      });

      expect(harness.pageListRequest).toEqual({
        allowRefreshSupersession: true,
        canceling: false,
        kind: "refresh",
        requestId: startupRefresh.requestId,
      });

      const prefetch = harness.guards.beginPageListRequest("prefetch");
      harness.guards.finishPageListRequest(startupRefresh);

      expect(harness.pageListRequest).toEqual({
        canceling: false,
        kind: "prefetch",
        requestId: prefetch.requestId,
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

  describe("reset", () => {
    it("resets mutable request guards on cleanup", () => {
      const harness = createRequestGuardHarness();
      const bucketList = harness.guards.beginBucketListRequest();
      const directJump = harness.guards.beginDirectJumpRequest();
      const objectDetails = harness.guards.beginObjectDetailsRequest();
      const tabActivation = harness.guards.beginTabActivationRequest();
      const pageList = harness.guards.beginPageListRequest("prefetch");
      const loadAll = harness.guards.beginLoadAllRequest(4);

      harness.guards.setPrefetchContinuation("token-1");
      harness.guards.resetRequestGuards();

      expect(harness.guards.isCurrentBucketListRequest(bucketList)).toBe(false);
      expect(harness.guards.isCurrentDirectJumpRequest(directJump)).toBe(false);
      expect(harness.guards.isCurrentObjectDetailsRequest(objectDetails)).toBe(false);
      expect(harness.guards.isCurrentTabActivationRequest(tabActivation)).toBe(false);
      expect(harness.guards.isCurrentPageListRequest(pageList)).toBe(false);
      expect(harness.guards.isCurrentLoadAllRequest(loadAll)).toBe(false);
      expect(harness.guards.isPrefetchContinuationActive("token-1")).toBe(false);
    });
  });
});
