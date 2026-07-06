/* oxlint-disable vitest/require-mock-type-parameters */
import { describe, expect, it, vi } from "vitest";
import { installCrashHandlers } from "./crashHandling.js";
import { makeLogger, makeProcess, nextTick } from "./crashHandlingTestHarness.js";
import type { Logger } from "../logging/logger.js";

describe("crash handling dialog failures", () => {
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
