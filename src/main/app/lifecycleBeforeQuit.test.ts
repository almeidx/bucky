/* oxlint-disable vitest/require-mock-type-parameters */
import { describe, expect, it, vi } from "vitest";
import { createBeforeQuitHandler } from "./lifecycle.js";

describe("main lifecycle before-quit shutdown", () => {
  it("waits for queue shutdown and temp cleanup before quitting on the first before-quit event", async () => {
    const shutdownGate = deferred();
    const cleanupGate = deferred();
    const cleanupStarted = deferred();
    const quitCalled = deferred();
    const queue = {
      shutdown: vi.fn(async () => shutdownGate.promise),
    };
    const cleanupTemp = vi.fn(async () => {
      cleanupStarted.resolve();
      return cleanupGate.promise;
    });
    const quit = vi.fn(() => quitCalled.resolve());
    const event = { preventDefault: vi.fn() };
    const handler = createBeforeQuitHandler({
      getQueue: () => queue,
      cleanupTemp,
      quit,
    });

    handler(event);
    handler(event);

    expect(event.preventDefault).toHaveBeenCalledOnce();
    expect(queue.shutdown).toHaveBeenCalledOnce();
    expect(quit).not.toHaveBeenCalled();

    shutdownGate.resolve();
    await cleanupStarted.promise;

    expect(cleanupTemp).toHaveBeenCalledOnce();
    expect(quit).not.toHaveBeenCalled();

    cleanupGate.resolve();
    await quitCalled.promise;

    expect(quit).toHaveBeenCalledOnce();
  });

  it("still quits when queue shutdown rejects", async () => {
    const queue = {
      shutdown: vi.fn(async () => {
        throw new Error("shutdown failed");
      }),
    };
    const cleanupTemp = vi.fn(async () => undefined);
    const quitCalled = deferred();
    const quit = vi.fn(() => quitCalled.resolve());
    const handler = createBeforeQuitHandler({
      getQueue: () => queue,
      cleanupTemp,
      quit,
    });

    handler({ preventDefault: vi.fn() });
    await quitCalled.promise;

    expect(queue.shutdown).toHaveBeenCalledOnce();
    expect(cleanupTemp).toHaveBeenCalledOnce();
    expect(quit).toHaveBeenCalledOnce();
  });

  it("still quits when temp cleanup rejects", async () => {
    const queue = {
      shutdown: vi.fn(async () => undefined),
    };
    const cleanupTemp = vi.fn(async () => {
      throw new Error("temp cleanup failed");
    });
    const quitCalled = deferred();
    const quit = vi.fn(() => quitCalled.resolve());
    const handler = createBeforeQuitHandler({
      getQueue: () => queue,
      cleanupTemp,
      quit,
    });

    handler({ preventDefault: vi.fn() });
    await quitCalled.promise;

    expect(queue.shutdown).toHaveBeenCalledOnce();
    expect(cleanupTemp).toHaveBeenCalledOnce();
    expect(quit).toHaveBeenCalledOnce();
  });

  it("quits cleanly on before-quit when no operation queue exists yet", async () => {
    const cleanupTemp = vi.fn(async () => undefined);
    const quitCalled = deferred();
    const quit = vi.fn(() => quitCalled.resolve());
    const event = { preventDefault: vi.fn() };
    const handler = createBeforeQuitHandler({
      getQueue: () => undefined,
      cleanupTemp,
      quit,
    });

    handler(event);
    await quitCalled.promise;

    expect(event.preventDefault).toHaveBeenCalledOnce();
    expect(cleanupTemp).toHaveBeenCalledOnce();
    expect(quit).toHaveBeenCalledOnce();
  });
});

function deferred(): {
  promise: Promise<void>;
  resolve(): void;
} {
  let resolve: (() => void) | undefined;
  const promise = new Promise<void>((innerResolve) => {
    resolve = innerResolve;
  });
  return {
    promise,
    resolve: () => resolve?.(),
  };
}
