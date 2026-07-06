import { describe, expect, it, vi } from "vitest";
import { objectRow, type ListPrefix } from "./loadAllActionRunnerTestHelpers.js";
import { createLoadAllRunnerHarness } from "./loadAllRunnerTestHarness.js";
import type { LoadAllCancelState } from "../request-guards/requestGuards.js";

describe("loadAllRunner cancellation", () => {
  it("stops before requesting another page when cancellation is already requested", async () => {
    const harness = createLoadAllRunnerHarness({ initialCancelState: { canceled: true } });

    const loaded = await harness.run();

    expect(loaded).toBe(false);
    expect(harness.api.listPrefix).not.toHaveBeenCalled();
    expect(harness.page).toMatchObject({
      rows: [objectRow("logs/a.txt")],
      continuationToken: "next",
      isTruncated: true,
      loading: false,
      status: "Load all canceled after 1 loaded.",
    });
  });

  it("ignores a late successful response after cancellation", async () => {
    let cancelState: LoadAllCancelState | undefined;
    const harness = createLoadAllRunnerHarness({
      onBeginLoadAllRequest: (state) => {
        cancelState = state;
      },
      api: {
        listPrefix: vi.fn<ListPrefix>(async () => {
          cancelState!.canceled = true;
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
      loading: false,
      status: "Load all canceled after 1 loaded.",
    });
  });
});
