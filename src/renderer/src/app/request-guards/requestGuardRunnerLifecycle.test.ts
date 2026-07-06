import { describe, expect, it } from "vitest";
import { createRequestGuardHarness } from "./requestGuardRunnerTestHarness.js";

describe("requestGuardRunner lifecycle", () => {
  it("exposes purpose-specific request ids from one sequence", () => {
    const harness = createRequestGuardHarness();

    expect(harness.guards.nextRequestId("preview")).toBe("preview-1");
    expect(harness.guards.nextRequestId("load-all")).toBe("load-all-2");
    expect(harness.guards.nextRequestId("preview")).toBe("preview-3");
  });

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
