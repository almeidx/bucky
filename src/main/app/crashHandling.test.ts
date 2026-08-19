/* oxlint-disable vitest/require-mock-type-parameters */
import { describe, expect, it, vi } from "vitest";
import { installCrashHandlers, type CrashDialogLike, type CrashEvent } from "./crashHandling.js";
import { makeLogger, makeProcess, nextTick } from "./crashHandlingTestHarness.js";
import type { Logger } from "../logging/logger.js";

const CRASH_TITLE = "Bucky crashed";
const CRASH_LOG_FAILED =
  "Bucky caught an unrecoverable error, but writing the local crash log failed.";

function makeFailingLogger(crashError: Error, warnError?: Error): Logger {
  return {
    crash: vi.fn(async () => {
      throw crashError;
    }),
    warn: vi.fn(async () => {
      if (warnError) {
        throw warnError;
      }
      return undefined;
    }),
  } as unknown as Logger;
}

function makeThrowingDialog(): CrashDialogLike {
  return {
    showErrorBox: vi.fn(() => {
      throw new Error("dialog unavailable");
    }),
  };
}

async function reportCrash(input: {
  logger: Logger;
  dialog: CrashDialogLike;
  event?: CrashEvent;
  reason?: unknown;
}): Promise<unknown[]> {
  const fakeProcess = makeProcess();
  const unhandled: unknown[] = [];
  const onUnhandled = (reason: unknown): void => {
    unhandled.push(reason);
  };

  process.on("unhandledRejection", onUnhandled);
  try {
    installCrashHandlers({ process: fakeProcess, logger: input.logger, dialog: input.dialog });
    fakeProcess.emit(input.event ?? "uncaughtException", input.reason ?? new Error("boom"));
    await nextTick();
    await nextTick();
  } finally {
    process.off("unhandledRejection", onUnhandled);
  }

  return unhandled;
}

describe("crash handling", () => {
  it("writes a redacted crash log and shows a friendly dialog for uncaught exceptions", async () => {
    const logger = makeLogger("/tmp/bucky-crash.log");
    const dialog = { showErrorBox: vi.fn() };

    await reportCrash({
      logger,
      dialog,
      reason: new Error("secretAccessKey = SHOULD_NOT_APPEAR"),
    });

    expect(logger.crash).toHaveBeenCalledWith(expect.any(Error));
    expect(dialog.showErrorBox).toHaveBeenCalledWith(
      CRASH_TITLE,
      "A local redacted crash log was written to /tmp/bucky-crash.log.",
    );
  });

  it("treats unhandled rejections as crash reports", async () => {
    const logger = makeLogger("/tmp/bucky-rejection.log");
    const dialog = { showErrorBox: vi.fn() };

    await reportCrash({
      logger,
      dialog,
      event: "unhandledRejection",
      reason: { headers: { Authorization: "Bearer SHOULD_NOT_APPEAR" } },
    });

    expect(logger.crash).toHaveBeenCalledWith({
      headers: { Authorization: "Bearer SHOULD_NOT_APPEAR" },
    });
    expect(logger.warn).not.toHaveBeenCalled();
    expect(dialog.showErrorBox).toHaveBeenCalledWith(
      CRASH_TITLE,
      "A local redacted crash log was written to /tmp/bucky-rejection.log.",
    );
  });

  it("warns and still shows a friendly dialog when crash log writing fails", async () => {
    const crashError = new Error("disk full");
    const logger = makeFailingLogger(crashError);
    const dialog = { showErrorBox: vi.fn() };

    await reportCrash({ logger, dialog });

    expect(logger.warn).toHaveBeenCalledWith("Failed to write crash log", crashError);
    expect(dialog.showErrorBox).toHaveBeenCalledWith(CRASH_TITLE, CRASH_LOG_FAILED);
  });

  it("keeps the fallback crash dialog when the warning write also fails", async () => {
    const crashError = new Error("disk full");
    const logger = makeFailingLogger(crashError, new Error("log directory missing"));
    const dialog = { showErrorBox: vi.fn() };

    const unhandled = await reportCrash({ logger, dialog });

    expect(logger.warn).toHaveBeenCalledWith("Failed to write crash log", crashError);
    expect(dialog.showErrorBox).toHaveBeenCalledWith(CRASH_TITLE, CRASH_LOG_FAILED);
    expect(unhandled).toEqual([]);
  });

  it("does not treat successful crash-log dialog failures as crash-log failures", async () => {
    const logger = makeLogger("/tmp/bucky-crash.log");
    const dialog = makeThrowingDialog();

    const unhandled = await reportCrash({ logger, dialog });

    expect(logger.crash).toHaveBeenCalledWith(expect.any(Error));
    expect(logger.warn).not.toHaveBeenCalled();
    expect(dialog.showErrorBox).toHaveBeenCalledWith(
      CRASH_TITLE,
      "A local redacted crash log was written to /tmp/bucky-crash.log.",
    );
    expect(unhandled).toEqual([]);
  });

  it("does not create an unhandled rejection when the fallback crash dialog fails", async () => {
    const crashError = new Error("disk full");
    const logger = makeFailingLogger(crashError);
    const dialog = makeThrowingDialog();

    const unhandled = await reportCrash({ logger, dialog });

    expect(logger.warn).toHaveBeenCalledWith("Failed to write crash log", crashError);
    expect(dialog.showErrorBox).toHaveBeenCalledWith(CRASH_TITLE, CRASH_LOG_FAILED);
    expect(unhandled).toEqual([]);
  });
});
