/* oxlint-disable vitest/require-mock-type-parameters */
import { describe, expect, it, vi } from "vitest";
import { installCrashHandlers, type CrashEvent, type CrashProcessLike } from "./crashHandling.js";
import type { Logger } from "./logger.js";

describe("crash handling", () => {
  it("writes a redacted crash log and shows a friendly dialog for uncaught exceptions", async () => {
    const process = makeProcess();
    const logger = makeLogger("/tmp/bucky-crash.log");
    const dialog = { showErrorBox: vi.fn() };

    installCrashHandlers({ process, logger, dialog });
    process.emit("uncaughtException", new Error("secretAccessKey = SHOULD_NOT_APPEAR"));
    await nextTick();

    expect(logger.crash).toHaveBeenCalledWith(expect.any(Error));
    expect(dialog.showErrorBox).toHaveBeenCalledWith(
      "Bucky crashed",
      "A local redacted crash log was written to /tmp/bucky-crash.log.",
    );
  });

  it("treats unhandled rejections as crash reports", async () => {
    const process = makeProcess();
    const logger = makeLogger("/tmp/bucky-rejection.log");
    const dialog = { showErrorBox: vi.fn() };

    installCrashHandlers({ process, logger, dialog });
    process.emit("unhandledRejection", {
      headers: { Authorization: "Bearer SHOULD_NOT_APPEAR" },
    });
    await nextTick();

    expect(logger.crash).toHaveBeenCalledWith({
      headers: { Authorization: "Bearer SHOULD_NOT_APPEAR" },
    });
    expect(logger.warn).not.toHaveBeenCalled();
    expect(dialog.showErrorBox).toHaveBeenCalledWith(
      "Bucky crashed",
      "A local redacted crash log was written to /tmp/bucky-rejection.log.",
    );
  });

  it("warns and still shows a friendly dialog when crash log writing fails", async () => {
    const process = makeProcess();
    const crashError = new Error("disk full");
    const logger = {
      crash: vi.fn(async () => {
        throw crashError;
      }),
      warn: vi.fn(async () => undefined),
    } as unknown as Logger;
    const dialog = { showErrorBox: vi.fn() };

    installCrashHandlers({ process, logger, dialog });
    process.emit("uncaughtException", new Error("boom"));
    await nextTick();

    expect(logger.warn).toHaveBeenCalledWith("Failed to write crash log", crashError);
    expect(dialog.showErrorBox).toHaveBeenCalledWith(
      "Bucky crashed",
      "Bucky caught an unrecoverable error, but writing the local crash log failed.",
    );
  });

  it("keeps the fallback crash dialog when the warning write also fails", async () => {
    const fakeProcess = makeProcess();
    const crashError = new Error("disk full");
    const warnError = new Error("log directory missing");
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const logger = {
      crash: vi.fn(async () => {
        throw crashError;
      }),
      warn: vi.fn(async () => {
        throw warnError;
      }),
    } as unknown as Logger;
    const dialog = { showErrorBox: vi.fn() };

    try {
      process.on("unhandledRejection", onUnhandled);
      installCrashHandlers({ process: fakeProcess, logger, dialog });
      fakeProcess.emit("uncaughtException", new Error("boom"));
      await nextTick();
      await nextTick();

      expect(logger.warn).toHaveBeenCalledWith("Failed to write crash log", crashError);
      expect(dialog.showErrorBox).toHaveBeenCalledWith(
        "Bucky crashed",
        "Bucky caught an unrecoverable error, but writing the local crash log failed.",
      );
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("does not treat successful crash-log dialog failures as crash-log failures", async () => {
    const fakeProcess = makeProcess();
    const logger = makeLogger("/tmp/bucky-crash.log");
    const dialogError = new Error("dialog unavailable");
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const dialog = {
      showErrorBox: vi.fn(() => {
        throw dialogError;
      }),
    };

    try {
      process.on("unhandledRejection", onUnhandled);
      installCrashHandlers({ process: fakeProcess, logger, dialog });
      fakeProcess.emit("uncaughtException", new Error("boom"));
      await nextTick();
      await nextTick();

      expect(logger.crash).toHaveBeenCalledWith(expect.any(Error));
      expect(logger.warn).not.toHaveBeenCalled();
      expect(dialog.showErrorBox).toHaveBeenCalledWith(
        "Bucky crashed",
        "A local redacted crash log was written to /tmp/bucky-crash.log.",
      );
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("does not create an unhandled rejection when the fallback crash dialog fails", async () => {
    const fakeProcess = makeProcess();
    const crashError = new Error("disk full");
    const dialogError = new Error("dialog unavailable");
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const logger = {
      crash: vi.fn(async () => {
        throw crashError;
      }),
      warn: vi.fn(async () => undefined),
    } as unknown as Logger;
    const dialog = {
      showErrorBox: vi.fn(() => {
        throw dialogError;
      }),
    };

    try {
      process.on("unhandledRejection", onUnhandled);
      installCrashHandlers({ process: fakeProcess, logger, dialog });
      fakeProcess.emit("uncaughtException", new Error("boom"));
      await nextTick();
      await nextTick();

      expect(logger.warn).toHaveBeenCalledWith("Failed to write crash log", crashError);
      expect(dialog.showErrorBox).toHaveBeenCalledWith(
        "Bucky crashed",
        "Bucky caught an unrecoverable error, but writing the local crash log failed.",
      );
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });
});

function makeLogger(crashPath: string): Logger {
  return {
    crash: vi.fn(async () => crashPath),
    warn: vi.fn(async () => undefined),
  } as unknown as Logger;
}

function makeProcess(): CrashProcessLike & { emit(event: CrashEvent, error: unknown): void } {
  const listeners = new Map<CrashEvent, (error: unknown) => void>();
  return {
    on(event, listener): void {
      listeners.set(event, listener);
    },
    emit(event, error): void {
      listeners.get(event)?.(error);
    },
  };
}

async function nextTick(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
}
