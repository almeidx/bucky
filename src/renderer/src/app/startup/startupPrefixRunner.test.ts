import { describe, expect, it } from "vitest";
import { connectionId, tab } from "./startupPrefixStateTestHelpers.js";
import { createHarness } from "./startupPrefixRunnerTestHarness.js";

describe("startupPrefixRunner", () => {
  it("does nothing for active tabs without a connection and bucket", async () => {
    const harness = createHarness({
      active: tab({ bucket: undefined, connectionId: undefined }),
    });

    await harness.run();

    expect(harness.beginPageListRequest).not.toHaveBeenCalled();
    expect(harness.api.listPrefix).not.toHaveBeenCalled();
    expect(harness.finishPageListRequest).not.toHaveBeenCalled();
    expect(harness.objectPage.status).toBe("Ready.");
  });

  it("starts and finishes a refresh request around the startup list call", async () => {
    const harness = createHarness();

    await harness.run();

    expect(harness.beginPageListRequest).toHaveBeenCalledWith("refresh", {
      allowRefreshSupersession: true,
    });
    expect(harness.api.listPrefix).toHaveBeenCalledWith({
      connectionId,
      bucket: "example-backups",
      prefix: "logs/",
      requestId: "request-1",
    });
    expect(harness.finishPageListRequest).toHaveBeenCalledWith(harness.cancelState);
  });
});
