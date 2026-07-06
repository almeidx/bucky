/* oxlint-disable vitest/require-mock-type-parameters */
import { describe, expect, it, vi } from "vitest";
import { installCrashHandlers } from "./crashHandling.js";
import { makeLogger, makeProcess, nextTick } from "./crashHandlingTestHarness.js";
import type { Logger } from "../logging/logger.js";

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
});
