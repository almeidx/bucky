import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AppPaths } from "./paths.js";
import { Logger, warnBestEffort, type WarningLogger } from "./logger.js";

describe("Logger", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("writes redacted warnings, verbose debug lines, diagnostics, and crash logs", async () => {
    const { root, paths } = await makePaths();
    try {
      const logger = new Logger(paths);
      await logger.warn("saving credentials", {
        accessKeyId: "RAW_KEY_SHOULD_NOT_APPEAR",
        secretAccessKey: "SHOULD_NOT_APPEAR",
        sessionToken: "TOKEN_SHOULD_NOT_APPEAR",
        headers: {
          Authorization: "Bearer HEADER_SHOULD_NOT_APPEAR",
        },
      });
      await logger.debug("hidden debug");
      logger.setVerbose(true);
      await logger.debug("visible debug");
      const diagnostic = logger.addDiagnostic({
        operation: "presign",
        message: "token = TOKEN_SHOULD_NOT_APPEAR accessKeyId=RAW_KEY_SHOULD_NOT_APPEAR",
        raw: 'Authorization: Bearer HEADER_SHOULD_NOT_APPEAR\n{"secret_access_key":"SHOULD_NOT_APPEAR","aws_session_token":"TOKEN_SHOULD_NOT_APPEAR","awsAccessKeyId":"RAW_KEY_SHOULD_NOT_APPEAR"}\nhttps://example.test?X-Amz-Signature=abc&X-Amz-Credential=AKIA&AWSAccessKeyId=RAW_KEY_SHOULD_NOT_APPEAR\nbroken://object X-Amz-Signature=rawsig&AWSAccessKeyId=RAW_KEY_SHOULD_NOT_APPEAR&Signature=legacy',
      });
      const crashFile = await logger.crash({
        awsAccessKeyId: "RAW_KEY_SHOULD_NOT_APPEAR",
        sessionToken: "TOKEN_SHOULD_NOT_APPEAR",
      });

      const log = await readFile(join(root, "bucky.log"), "utf8");
      const crash = await readFile(crashFile, "utf8");

      expect(log).toContain("WARN");
      expect(log).toContain("visible debug");
      expect(log).not.toContain("hidden debug");
      expect(log).not.toContain("RAW_KEY_SHOULD_NOT_APPEAR");
      expect(log).not.toContain("SHOULD_NOT_APPEAR");
      expect(log).not.toContain("TOKEN_SHOULD_NOT_APPEAR");
      expect(log).not.toContain("HEADER_SHOULD_NOT_APPEAR");
      expect(diagnostic.message).toContain("[REDACTED]");
      expect(diagnostic.raw).toContain("[REDACTED]");
      expect(diagnostic.raw).not.toContain("RAW_KEY_SHOULD_NOT_APPEAR");
      expect(diagnostic.raw).toContain("Signature=[REDACTED]");
      expect(crash).not.toContain("RAW_KEY_SHOULD_NOT_APPEAR");
      expect(crash).not.toContain("TOKEN_SHOULD_NOT_APPEAR");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("rotates oversized log files before appending", async () => {
    const { root, paths } = await makePaths();
    try {
      await writeFile(join(root, "bucky.log"), "x".repeat(2 * 1024 * 1024));
      const logger = new Logger(paths);

      await logger.warn("after rotation");

      expect((await stat(join(root, "bucky.1.log"))).size).toBe(2 * 1024 * 1024);
      expect(await readFile(join(root, "bucky.log"), "utf8")).toContain("after rotation");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("keeps same-millisecond crash reports in separate redacted files", async () => {
    const { root, paths } = await makePaths();
    try {
      vi.useFakeTimers();
      vi.setSystemTime(new Date("2026-06-08T12:00:00.000Z"));
      const logger = new Logger(paths);

      const firstCrashFile = await logger.crash({
        secretAccessKey: "FIRST_SECRET_SHOULD_NOT_APPEAR",
      });
      const secondCrashFile = await logger.crash({
        secretAccessKey: "SECOND_SECRET_SHOULD_NOT_APPEAR",
      });

      expect(firstCrashFile).not.toBe(secondCrashFile);
      expect(firstCrashFile).toMatch(/crash-\d+-[0-9a-f-]+\.log$/u);
      expect(secondCrashFile).toMatch(/crash-\d+-[0-9a-f-]+\.log$/u);
      await expect(readFile(firstCrashFile, "utf8")).resolves.not.toContain(
        "FIRST_SECRET_SHOULD_NOT_APPEAR",
      );
      await expect(readFile(secondCrashFile, "utf8")).resolves.not.toContain(
        "SECOND_SECRET_SHOULD_NOT_APPEAR",
      );
    } finally {
      vi.useRealTimers();
      await rm(root, { recursive: true, force: true });
    }
  });

  it("keeps only the configured rotated log count in numeric order", async () => {
    const { root, paths } = await makePaths();
    try {
      await writeFile(join(root, "bucky.log"), "current".repeat(350_000));
      for (const index of [1, 2, 3, 4, 5, 6]) {
        await writeFile(join(root, `bucky.${index}.log`), `rotated-${index}`);
      }
      const logger = new Logger(paths);

      await logger.warn("after full rotation");

      expect(await readFile(join(root, "bucky.1.log"), "utf8")).toContain("current");
      expect(await readFile(join(root, "bucky.2.log"), "utf8")).toBe("rotated-1");
      expect(await readFile(join(root, "bucky.5.log"), "utf8")).toBe("rotated-4");
      await expect(readFile(join(root, "bucky.6.log"), "utf8")).rejects.toMatchObject({
        code: "ENOENT",
      });
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("records diagnostics without raw detail", async () => {
    const { root, paths } = await makePaths();
    try {
      const logger = new Logger(paths);

      const diagnostic = logger.addDiagnostic({
        operation: "list",
        message: "safe diagnostic",
      });

      expect(diagnostic.raw).toBeUndefined();
      await expectLogToContain(root, "safe diagnostic");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("keeps diagnostics in memory when background log writes fail", async () => {
    const { root, paths } = await makePaths();
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    try {
      const logger = new Logger(paths);
      await rm(root, { recursive: true, force: true });
      process.on("unhandledRejection", onUnhandled);

      const diagnostic = logger.addDiagnostic({
        operation: "list",
        message: "log path disappeared",
      });
      await nextTick();

      expect(diagnostic.message).toBe("log path disappeared");
      expect(logger.diagnostics).toEqual([diagnostic]);
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
      await rm(root, { recursive: true, force: true });
    }
  });

  it("contains rejected best-effort warning writes", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const detail = new Error("original failure");
    const logger: WarningLogger = {
      warn: vi.fn<WarningLogger["warn"]>(async () => {
        throw new Error("log write failed");
      }),
    };
    process.on("unhandledRejection", onUnhandled);
    try {
      warnBestEffort(logger, "Failed to persist recent operation reports", detail);
      await nextTick();

      expect(logger.warn).toHaveBeenCalledWith(
        "Failed to persist recent operation reports",
        detail,
      );
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("contains thrown best-effort warning writes", () => {
    const detail = new Error("startup sweep failed");
    const logger: WarningLogger = {
      warn: vi.fn<WarningLogger["warn"]>(() => {
        throw new Error("log path unavailable");
      }),
    };

    expect(() => warnBestEffort(logger, "Failed to sweep partial files", detail)).not.toThrow();
    expect(logger.warn).toHaveBeenCalledWith("Failed to sweep partial files", detail);
  });
});

async function makePaths(): Promise<{ root: string; paths: AppPaths }> {
  const root = await mkdtemp(join(tmpdir(), "bucky-logger-"));
  return {
    root,
    paths: {
      configDir: root,
      stateDir: root,
      logDir: root,
      tempDir: root,
      configFile: join(root, "config.toml"),
      stateFile: join(root, "state.json"),
      partialRegistryFile: join(root, "partials.json"),
    },
  };
}

async function expectLogToContain(root: string, text: string): Promise<void> {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    try {
      if ((await readFile(join(root, "bucky.log"), "utf8")).includes(text)) {
        return;
      }
    } catch {
      // The diagnostic write is intentionally fire-and-forget.
    }
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
  expect(await readFile(join(root, "bucky.log"), "utf8")).toContain(text);
}

async function nextTick(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
}
