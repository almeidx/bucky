/* oxlint-disable vitest/require-mock-type-parameters */
import { describe, expect, it, vi } from "vitest";
import { createBeforeQuitHandler, installSingleInstanceGuard } from "./lifecycle.js";

describe("main lifecycle", () => {
  it("quits immediately when another app instance owns the lock", () => {
    const app = {
      requestSingleInstanceLock: vi.fn(() => false),
      quit: vi.fn(),
      on: vi.fn(),
    };
    const boot = vi.fn();

    const acquired = installSingleInstanceGuard({
      app,
      getMainWindow: () => undefined,
      boot,
    });

    expect(acquired).toBe(false);
    expect(app.quit).toHaveBeenCalledOnce();
    expect(app.on).not.toHaveBeenCalled();
    expect(boot).not.toHaveBeenCalled();
  });

  it("boots the first instance and focuses the existing window on a second instance", () => {
    let secondInstanceListener: (() => void) | undefined;
    const app = {
      requestSingleInstanceLock: vi.fn(() => true),
      quit: vi.fn(),
      on: vi.fn((_event: "second-instance", listener: () => void) => {
        secondInstanceListener = listener;
      }),
    };
    const window = {
      isMinimized: vi.fn(() => true),
      restore: vi.fn(),
      focus: vi.fn(),
    };
    const boot = vi.fn();

    const acquired = installSingleInstanceGuard({
      app,
      getMainWindow: () => window,
      boot,
    });
    secondInstanceListener?.();

    expect(acquired).toBe(true);
    expect(boot).toHaveBeenCalledOnce();
    expect(app.quit).not.toHaveBeenCalled();
    expect(window.restore).toHaveBeenCalledOnce();
    expect(window.focus).toHaveBeenCalledOnce();
  });

  it("ignores second-instance focus when the main window is not ready yet", () => {
    let secondInstanceListener: (() => void) | undefined;
    const app = {
      requestSingleInstanceLock: vi.fn(() => true),
      quit: vi.fn(),
      on: vi.fn((_event: "second-instance", listener: () => void) => {
        secondInstanceListener = listener;
      }),
    };
    const boot = vi.fn();

    const acquired = installSingleInstanceGuard({
      app,
      getMainWindow: () => undefined,
      boot,
    });
    secondInstanceListener?.();

    expect(acquired).toBe(true);
    expect(boot).toHaveBeenCalledOnce();
    expect(app.quit).not.toHaveBeenCalled();
  });

  it("focuses a visible existing window without restoring it", () => {
    let secondInstanceListener: (() => void) | undefined;
    const app = {
      requestSingleInstanceLock: vi.fn(() => true),
      quit: vi.fn(),
      on: vi.fn((_event: "second-instance", listener: () => void) => {
        secondInstanceListener = listener;
      }),
    };
    const window = {
      isMinimized: vi.fn(() => false),
      restore: vi.fn(),
      focus: vi.fn(),
    };

    installSingleInstanceGuard({
      app,
      getMainWindow: () => window,
      boot: vi.fn(),
    });
    secondInstanceListener?.();

    expect(window.restore).not.toHaveBeenCalled();
    expect(window.focus).toHaveBeenCalledOnce();
  });

  it("shows a hidden existing window before focusing it on a second instance", () => {
    let secondInstanceListener: (() => void) | undefined;
    const app = {
      requestSingleInstanceLock: vi.fn(() => true),
      quit: vi.fn(),
      on: vi.fn((_event: "second-instance", listener: () => void) => {
        secondInstanceListener = listener;
      }),
    };
    const window = {
      isMinimized: vi.fn(() => false),
      isVisible: vi.fn(() => false),
      restore: vi.fn(),
      show: vi.fn(),
      focus: vi.fn(),
    };

    installSingleInstanceGuard({
      app,
      getMainWindow: () => window,
      boot: vi.fn(),
    });
    secondInstanceListener?.();

    expect(window.restore).not.toHaveBeenCalled();
    expect(window.show).toHaveBeenCalledOnce();
    expect(window.focus).toHaveBeenCalledOnce();
  });

  it("waits for queue shutdown and temp cleanup before quitting on the first before-quit event", async () => {
    const shutdownGate = deferred();
    const cleanupGate = deferred();
    const queue = {
      shutdown: vi.fn(async () => shutdownGate.promise),
    };
    const cleanupTemp = vi.fn(async () => cleanupGate.promise);
    const quit = vi.fn();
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
    await nextTick();

    expect(cleanupTemp).toHaveBeenCalledOnce();
    expect(quit).not.toHaveBeenCalled();

    cleanupGate.resolve();
    await nextTick();

    expect(quit).toHaveBeenCalledOnce();
  });

  it("still quits when queue shutdown rejects", async () => {
    const queue = {
      shutdown: vi.fn(async () => {
        throw new Error("shutdown failed");
      }),
    };
    const cleanupTemp = vi.fn(async () => undefined);
    const quit = vi.fn();
    const handler = createBeforeQuitHandler({
      getQueue: () => queue,
      cleanupTemp,
      quit,
    });

    handler({ preventDefault: vi.fn() });
    await nextTick();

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
    const quit = vi.fn();
    const handler = createBeforeQuitHandler({
      getQueue: () => queue,
      cleanupTemp,
      quit,
    });

    handler({ preventDefault: vi.fn() });
    await nextTick();

    expect(queue.shutdown).toHaveBeenCalledOnce();
    expect(cleanupTemp).toHaveBeenCalledOnce();
    expect(quit).toHaveBeenCalledOnce();
  });

  it("quits cleanly on before-quit when no operation queue exists yet", async () => {
    const cleanupTemp = vi.fn(async () => undefined);
    const quit = vi.fn();
    const event = { preventDefault: vi.fn() };
    const handler = createBeforeQuitHandler({
      getQueue: () => undefined,
      cleanupTemp,
      quit,
    });

    handler(event);
    await nextTick();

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

async function nextTick(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
}
