import { chmod, mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Logger } from "./logger.js";
import { makeLoggerPaths } from "./loggerTestHarness.js";

describe("Logger", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("writes redacted warnings, verbose debug lines, diagnostics, and crash logs", async () => {
    const { root, paths } = await makeLoggerPaths();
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
    const { root, paths } = await makeLoggerPaths();
    try {
      await writeFile(join(root, "bucky.log"), "x".repeat(2 * 1024 * 1024));
      await chmod(join(root, "bucky.log"), 0o644);
      const logger = new Logger(paths);

      await logger.warn("after rotation");

      expect((await stat(join(root, "bucky.1.log"))).size).toBe(2 * 1024 * 1024);
      expect((await stat(join(root, "bucky.1.log"))).mode & 0o777).toBe(0o600);
      expect(await readFile(join(root, "bucky.log"), "utf8")).toContain("after rotation");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("repairs permissive existing log file permissions before appending", async () => {
    const { root, paths } = await makeLoggerPaths();
    try {
      const logFile = join(root, "bucky.log");
      await writeFile(logFile, "existing\n");
      await chmod(logFile, 0o644);
      const logger = new Logger(paths);

      await logger.warn("after permission repair");

      expect((await stat(logFile)).mode & 0o777).toBe(0o600);
      expect(await readFile(logFile, "utf8")).toContain("after permission repair");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("keeps same-millisecond crash reports in separate redacted files", async () => {
    const { root, paths } = await makeLoggerPaths();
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
    const { root, paths } = await makeLoggerPaths();
    try {
      await writeFile(join(root, "bucky.log"), "current".repeat(350_000));
      for (const index of [1, 2, 3, 4, 5, 6]) {
        await writeFile(join(root, `bucky.${index}.log`), `rotated-${index}`);
      }
      await writeFile(join(root, "bucky.extra.log"), "unrelated");
      await writeFile(join(root, "notes.log"), "notes");
      const logger = new Logger(paths);

      await logger.warn("after full rotation");

      expect(await readFile(join(root, "bucky.1.log"), "utf8")).toContain("current");
      expect(await readFile(join(root, "bucky.2.log"), "utf8")).toBe("rotated-1");
      expect(await readFile(join(root, "bucky.5.log"), "utf8")).toBe("rotated-4");
      expect(await readFile(join(root, "bucky.extra.log"), "utf8")).toBe("unrelated");
      expect(await readFile(join(root, "notes.log"), "utf8")).toBe("notes");
      await expect(readFile(join(root, "bucky.6.log"), "utf8")).rejects.toMatchObject({
        code: "ENOENT",
      });
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("keeps logging when rotated cleanup targets are directories", async () => {
    const { root, paths } = await makeLoggerPaths();
    try {
      await writeFile(join(root, "bucky.log"), "current".repeat(350_000));
      for (const index of [1, 2, 3, 4, 5, 6]) {
        const rotatedDirectory = join(root, `bucky.${index}.log`);
        await mkdir(rotatedDirectory);
        await writeFile(join(rotatedDirectory, "keep"), `rotated-${index}`);
      }
      const logger = new Logger(paths);

      await logger.warn("after blocked rotation");

      expect(await readFile(join(root, "bucky.log"), "utf8")).toContain("after blocked rotation");
      expect(await readFile(join(root, "bucky.6.log", "keep"), "utf8")).toBe("rotated-6");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});
