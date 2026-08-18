import { describe, expect, it } from "vitest";
import { createRequestGuardHarness } from "./requestGuardRunnerTestHarness.js";

describe("requestGuardRunner invalidation", () => {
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
});
