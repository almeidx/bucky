import { describe, expect, it } from "vitest";
import { connectionId, regionError, tab } from "./startupPrefixStateTestHelpers.js";
import { createHarness } from "./startupPrefixRunnerTestHarness.js";

describe("startup prefix load failure", () => {
  it("exits quietly for superseded list failures while finishing the request", async () => {
    const harness = createHarness({
      isCurrentPageListRequest: () => false,
      listError: regionError,
    });

    await harness.run();

    expect(harness.setDialog).not.toHaveBeenCalled();
    expect(harness.setCanceledPageList).not.toHaveBeenCalled();
    expect(harness.objectPage.status).toBe("Loading prefix.");
    expect(harness.finishPageListRequest).toHaveBeenCalledWith(harness.cancelState);
  });

  it("records stale status for list failures after the active tab changed", async () => {
    const harness = createHarness({
      listError: regionError,
    });
    harness.latestActiveTab.mockReturnValue(tab({ prefix: "archive/" }));

    await harness.run();

    expect(harness.setDialog).not.toHaveBeenCalled();
    expect(harness.setCanceledPageList).not.toHaveBeenCalled();
    expect(harness.objectPage.status).toBe(
      "Tab activation changed. Select the tab again to load it.",
    );
    expect(harness.finishPageListRequest).toHaveBeenCalledOnce();
  });

  it("preserves cancellation state for canceled list failures", async () => {
    const harness = createHarness({
      cancelState: { canceled: true, kind: "refresh", requestId: "request-1" },
      listError: new Error("Provider aborted."),
    });

    await harness.run();

    expect(harness.setCanceledPageList).toHaveBeenCalledWith(harness.cancelState);
    expect(harness.setDialog).not.toHaveBeenCalled();
    expect(harness.objectPage.status).toBe("Loading prefix.");
    expect(harness.finishPageListRequest).toHaveBeenCalledOnce();
  });

  it("falls back to refresh-to-load and opens region adoption dialogs on list failure", async () => {
    const harness = createHarness({
      listError: regionError,
    });

    await harness.run();

    expect(harness.setDialog).toHaveBeenCalledWith({
      kind: "region-mismatch",
      connectionId,
      bucket: "example-backups",
      currentRegion: "us-east-1",
      correctRegion: "eu-west-1",
      retryTab: harness.active,
    });
    expect(harness.objectPage).toMatchObject({
      loading: false,
      status: "Refresh to load.",
    });
    expect(harness.finishPageListRequest).toHaveBeenCalledOnce();
  });
});
