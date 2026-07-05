import { describe, expect, it, vi } from "vitest";
import { beginDirectJumpRequestWithInvalidation } from "./requestGuardDirectJump.js";

describe("requestGuardDirectJump", () => {
  it("invalidates competing requests around direct-jump request creation in order", () => {
    const calls: string[] = [];
    const requestId = beginDirectJumpRequestWithInvalidation({
      directJumpRequests: {
        beginRequest: vi.fn<() => number>(() => {
          calls.push("direct-jump");
          return 42;
        }),
        invalidateRequest: vi.fn<() => void>(),
      },
      loadAllRequests: {
        invalidateLoadAllRequest: vi.fn<() => void>(() => {
          calls.push("load-all");
        }),
      },
      objectDetailsRequests: {
        invalidateRequest: vi.fn<() => void>(() => {
          calls.push("object-details");
        }),
      },
      pageListRequests: {
        invalidatePageListRequest: vi.fn<() => void>(() => {
          calls.push("page-list");
        }),
      },
      tabActivationRequests: {
        invalidateRequest: vi.fn<() => void>(() => {
          calls.push("tab-activation");
        }),
      },
    });

    expect(requestId).toBe(42);
    expect(calls).toEqual([
      "tab-activation",
      "page-list",
      "load-all",
      "direct-jump",
      "object-details",
    ]);
  });
});
