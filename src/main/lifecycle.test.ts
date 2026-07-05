/* oxlint-disable vitest/require-mock-type-parameters */
import { describe, expect, it, vi } from "vitest";
import { installSingleInstanceGuard } from "./lifecycle.js";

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
});
