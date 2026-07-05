import { describe, expect, it, vi } from "vitest";
import { type CancelListPrefixRequest, createHarness } from "./loadAllActionRunnerTestHelpers.js";

describe("loadAllActionRunner cancellation actions", () => {
  it("cancels active load-all requests and forwards cancel IPC failures to page status", async () => {
    const harness = createHarness({
      api: {
        cancelListPrefixRequest: vi.fn<CancelListPrefixRequest>(async () => {
          throw new Error("Cancel IPC unavailable.");
        }),
      },
      cancelState: { canceled: false, requestId: "load-all-page-1", rowsLoaded: 10 },
    });

    harness.actions.cancelLoadAllRows();
    await Promise.resolve();

    expect(harness.loadAllRequests.cancelLoadAllRequest).toHaveBeenCalledOnce();
    expect(harness.api.cancelListPrefixRequest).toHaveBeenCalledWith("load-all-page-1");
    expect(harness.page.status).toBe("Cancel load all failed: Cancel IPC unavailable.");
  });

  it("does not write canceling state when no load-all request is active", () => {
    const harness = createHarness({ cancelState: undefined });

    harness.actions.cancelLoadAllRows();

    expect(harness.api.cancelListPrefixRequest).not.toHaveBeenCalled();
    expect(harness.page.status).toBe("Ready.");
  });

  it("marks canceling state without IPC when active requests have no page request id", () => {
    const harness = createHarness({
      cancelState: { canceled: false, rowsLoaded: 10 },
    });

    harness.actions.cancelLoadAllRows();

    expect(harness.loadAllRequests.cancelLoadAllRequest).toHaveBeenCalledOnce();
    expect(harness.api.cancelListPrefixRequest).not.toHaveBeenCalled();
    expect(harness.page.status).toBe("Canceling load all.");
  });
});
