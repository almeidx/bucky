import { describe, expect, it, vi } from "vitest";
import type { NormalizedError } from "../../../../shared/types.js";
import { objectRow, type ListPrefix } from "./loadAllActionRunnerTestHelpers.js";
import { createLoadAllRunnerHarness } from "./loadAllRunnerTestHarness.js";

describe("loadAllRunner failure", () => {
  it("preserves loaded rows and marks the visible bucket erroring when continuation loading fails", async () => {
    const normalized = {
      category: "network",
      title: "Provider offline",
      message: "The provider is offline.",
      hint: "Check the endpoint.",
    } satisfies NormalizedError;
    const harness = createLoadAllRunnerHarness({
      api: {
        listPrefix: vi.fn<ListPrefix>(async () => {
          throw normalized;
        }),
      },
    });

    const loaded = await harness.run();

    expect(loaded).toBe(false);
    expect(harness.updateVisibleBucketStatus).toHaveBeenCalledWith(
      "example-backups",
      "error",
      normalized,
    );
    expect(harness.page).toMatchObject({
      rows: [objectRow("logs/a.txt")],
      continuationToken: "next",
      isTruncated: true,
      loading: false,
      status: "The provider is offline.",
    });
  });
});
