import { describe, expect, it } from "vitest";
import { STALE_LOAD_ALL_STATUS } from "./loadAllStatusState.js";
import { activeTab, objectPage } from "./loadAllActionRunnerTestHelpers.js";
import { createLoadAllRunnerHarness } from "./loadAllRunnerTestHarness.js";

describe("loadAllRunner preflight", () => {
  it("records stale status before starting requests", async () => {
    const harness = createLoadAllRunnerHarness({
      latestActiveTab: () => activeTab({ prefix: "archive/" }),
    });

    const loaded = await harness.run();

    expect(loaded).toBe(false);
    expect(harness.loadAllRequests.beginLoadAllRequest).not.toHaveBeenCalled();
    expect(harness.api.listPrefix).not.toHaveBeenCalled();
    expect(harness.page.status).toBe(STALE_LOAD_ALL_STATUS);
  });

  it("does not start request lifecycle for truncated pages without a continuation token", async () => {
    const harness = createLoadAllRunnerHarness({
      page: objectPage({ continuationToken: undefined, fullyLoaded: false, isTruncated: true }),
    });

    const loaded = await harness.run();

    expect(loaded).toBe(false);
    expect(harness.loadAllRequests.beginLoadAllRequest).not.toHaveBeenCalled();
    expect(harness.api.listPrefix).not.toHaveBeenCalled();
    expect(harness.page.status).toBe("Ready.");
  });
});
