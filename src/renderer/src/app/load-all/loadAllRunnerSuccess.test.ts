import { describe, expect, it } from "vitest";
import { objectRow } from "./loadAllActionRunnerTestHelpers.js";
import { createLoadAllRunnerHarness } from "./loadAllRunnerTestHarness.js";

describe("loadAllRunner success", () => {
  it("loads remaining pages into the object page and verifies the bucket", async () => {
    const harness = createLoadAllRunnerHarness();

    const loaded = await harness.run();

    expect(loaded).toBe(true);
    expect(harness.api.listPrefix).toHaveBeenCalledWith({
      connectionId: harness.connectionId,
      bucket: "example-backups",
      prefix: "logs/",
      continuationToken: "next",
      requestId: "load-all-page-1",
    });
    expect(harness.updateVisibleBucketStatus).toHaveBeenCalledWith("example-backups", "verified");
    expect(harness.loadAllRequests.finishLoadAllRequest).toHaveBeenCalledWith(
      expect.objectContaining({ requestId: "load-all-page-1" }),
    );
    expect(harness.page).toMatchObject({
      rows: [objectRow("logs/a.txt"), objectRow("logs/b.txt")],
      continuationToken: undefined,
      isTruncated: false,
      loading: false,
      status: "Loaded 2 objects.",
      fullyLoaded: true,
    });
  });
});
