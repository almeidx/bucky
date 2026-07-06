import { describe, expect, it, vi } from "vitest";
import type { AppState } from "../../../../shared/types.js";
import { createHarness } from "./startupPrefixRunnerTestHarness.js";
import type { StartupPrefixRunnerDependencies } from "./startupPrefixRunner.js";

describe("startup prefix persistence cancellation", () => {
  it("preserves cancellation state when canceled during startup tab persistence", async () => {
    const persistence = deferredPersistence();
    const harness = createHarness({
      updateTab: vi.fn<StartupPrefixRunnerDependencies["api"]["updateTab"]>(() => {
        persistence.started();
        return persistence.promise;
      }),
    });

    const run = harness.run();
    await persistence.waitUntilStarted;
    harness.cancelState.canceled = true;
    persistence.resolve(harness.persistedState);
    await run;

    expect(harness.setCanceledPageList).toHaveBeenCalledWith(harness.cancelState);
    expect(harness.applyTabState).not.toHaveBeenCalled();
    expect(harness.objectPage.status).toBe("End of prefix.");
    expect(harness.finishPageListRequest).toHaveBeenCalledOnce();
  });

  it("preserves cancellation state when canceled persistence rejects", async () => {
    const persistence = deferredPersistence();
    const harness = createHarness({
      updateTab: vi.fn<StartupPrefixRunnerDependencies["api"]["updateTab"]>(() => {
        persistence.started();
        return persistence.promise;
      }),
    });

    const run = harness.run();
    await persistence.waitUntilStarted;
    harness.cancelState.canceled = true;
    persistence.reject(new Error("State store unavailable."));
    await run;

    expect(harness.setCanceledPageList).toHaveBeenCalledWith(harness.cancelState);
    expect(harness.applyTabState).not.toHaveBeenCalled();
    expect(harness.objectPage.status).toBe("End of prefix.");
    expect(harness.finishPageListRequest).toHaveBeenCalledOnce();
  });
});

function deferredPersistence(): {
  promise: Promise<AppState>;
  reject(error: unknown): void;
  resolve(state: AppState): void;
  started(): void;
  waitUntilStarted: Promise<void>;
} {
  let reject!: (error: unknown) => void;
  let resolve!: (state: AppState) => void;
  let started!: () => void;
  const promise = new Promise<AppState>((innerResolve, innerReject) => {
    resolve = innerResolve;
    reject = innerReject;
  });
  const waitUntilStarted = new Promise<void>((innerResolve) => {
    started = innerResolve;
  });
  return { promise, reject, resolve, started, waitUntilStarted };
}
