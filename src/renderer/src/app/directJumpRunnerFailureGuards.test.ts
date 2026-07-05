import { describe, expect, it, vi } from "vitest";
import { createHarness, type DirectJump } from "./directJumpRunnerTestHelpers.js";

describe("directJumpRunner failure guards", () => {
  it("suppresses region adoption and bucket errors when rejected direct jumps are already stale", async () => {
    const normalizedError = {
      category: "wrong-region",
      title: "Wrong region",
      message: "Use eu-west-1 for this bucket.",
      hint: "Remember the detected region.",
      retryable: true,
      bucket: "logs",
      currentRegion: "us-east-1",
      correctRegion: "eu-west-1",
    } as const;
    const harness = createHarness({
      api: {
        directJump: vi.fn<DirectJump>(async () => {
          throw normalizedError;
        }),
      },
      isCurrentDirectJumpRequest: vi
        .fn<(requestId: number) => boolean>()
        .mockReturnValueOnce(false),
    });

    await harness.run();

    expect(harness.promptForRegionAdoption).not.toHaveBeenCalled();
    expect(harness.updateVisibleBucketStatus).not.toHaveBeenCalled();
    expect(harness.api.updateTab).not.toHaveBeenCalled();
    expect(harness.page.status).toBe("Resolving path.");
  });
});
