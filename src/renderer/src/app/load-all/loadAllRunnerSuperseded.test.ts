import { describe, expect, it, vi } from "vitest";
import { objectRow, type ListPrefix } from "./loadAllActionRunnerTestHelpers.js";
import { createLoadAllRunnerHarness } from "./loadAllRunnerTestHarness.js";

describe("loadAllRunner superseded requests", () => {
  it("leaves superseded load-all requests without requesting or writing terminal status", async () => {
    const harness = createLoadAllRunnerHarness({ isCurrentLoadAllRequest: () => false });

    const loaded = await harness.run();

    expect(loaded).toBe(false);
    expect(harness.api.listPrefix).not.toHaveBeenCalled();
    expect(harness.page).toMatchObject({
      rows: [objectRow("logs/a.txt")],
      continuationToken: "next",
      isTruncated: true,
      loading: true,
      status: "Loading all rows.",
    });
  });

  it("ignores a late response after the load-all request is superseded", async () => {
    let current = true;
    const harness = createLoadAllRunnerHarness({
      isCurrentLoadAllRequest: () => current,
      api: {
        listPrefix: vi.fn<ListPrefix>(async () => {
          current = false;
          return {
            bucket: "example-backups",
            prefix: "logs/",
            rows: [objectRow("logs/b.txt")],
            continuationToken: undefined,
            isTruncated: false,
            loadedCount: 2,
            statusMessage: "Loaded 2 objects.",
          };
        }),
      },
    });

    const loaded = await harness.run();

    expect(loaded).toBe(false);
    expect(harness.updateVisibleBucketStatus).not.toHaveBeenCalled();
    expect(harness.page).toMatchObject({
      rows: [objectRow("logs/a.txt")],
      continuationToken: "next",
      isTruncated: true,
      loading: true,
      status: "Loading all rows.",
    });
  });
});
