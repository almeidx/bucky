import { rm } from "node:fs/promises";
import { describe, expect, it, vi } from "vitest";
import { Logger, warnBestEffort, type WarningLogger } from "./logger.js";
import { expectLogToContain, makeLoggerPaths, nextTick } from "./loggerTestHarness.js";

describe("Logger diagnostics", () => {
  it("records diagnostics without raw detail", async () => {
    const { root, paths } = await makeLoggerPaths();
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

  it("redacts diagnostic fields and drops implausible metadata", async () => {
    const { root, paths } = await makeLoggerPaths();
    try {
      const logger = new Logger(paths);

      const malformed = logger.addDiagnostic({
        operation: "list token = OPERATION_SECRET",
        bucket: "bucket X-Amz-Credential=RAW_BUCKET_SCOPE",
        endpoint:
          "https://AKIA_ENDPOINT:RAW_PASSWORD@example.test/path?secret=RAW_QUERY&X-Amz-Signature=RAW_SIGNATURE&safe=1",
        region: "us-east-1 sessionToken = REGION_TOKEN",
        httpStatus: 42,
        providerRequestId: "Authorization: Bearer REQUEST_SECRET",
        retryCount: -1,
        durationMs: Number.NaN,
        message: "message accessKeyId=RAW_MESSAGE_KEY",
        raw: "aws_secret_access_key = RAW_RAW_SECRET",
      });
      const valid = logger.addDiagnostic({
        operation: "head-object",
        bucket: " logs ",
        endpoint: " https://example.test ",
        region: " us-east-1 ",
        httpStatus: 599,
        providerRequestId: " REQ_OK ",
        retryCount: 0,
        durationMs: 0,
        message: "valid metadata",
        raw: " provider detail ",
      });

      expect(malformed.operation).not.toContain("OPERATION_SECRET");
      expect(malformed.bucket).not.toContain("RAW_BUCKET_SCOPE");
      expect(malformed.endpoint).toContain("safe=1");
      expect(malformed.endpoint).not.toMatch(/AKIA_ENDPOINT|RAW_PASSWORD|RAW_QUERY|RAW_SIGNATURE/u);
      expect(malformed.region).not.toContain("REGION_TOKEN");
      expect(malformed.providerRequestId).not.toContain("REQUEST_SECRET");
      expect(malformed.httpStatus).toBeUndefined();
      expect(malformed.retryCount).toBeUndefined();
      expect(malformed.durationMs).toBeUndefined();
      expect(malformed.message).not.toContain("RAW_MESSAGE_KEY");
      expect(malformed.raw).not.toContain("RAW_RAW_SECRET");
      expect(valid).toEqual(
        expect.objectContaining({
          bucket: "logs",
          endpoint: "https://example.test/",
          region: "us-east-1",
          httpStatus: 599,
          providerRequestId: "REQ_OK",
          retryCount: 0,
          durationMs: 0,
          raw: "provider detail",
        }),
      );
      await expectLogToContain(root, "valid metadata");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("drops blank and malformed optional diagnostic text fields", async () => {
    const { root, paths } = await makeLoggerPaths();
    try {
      const logger = new Logger(paths);

      const diagnostic = logger.addDiagnostic({
        operation: 42 as unknown as string,
        bucket: " ",
        endpoint: " ",
        region: ["us-east-1"] as unknown as string,
        providerRequestId: " ",
        message: 42 as unknown as string,
        raw: " ",
      });

      expect(diagnostic.operation).toBe("");
      expect(diagnostic.message).toBe("");
      expect(diagnostic.bucket).toBeUndefined();
      expect(diagnostic.endpoint).toBeUndefined();
      expect(diagnostic.region).toBeUndefined();
      expect(diagnostic.providerRequestId).toBeUndefined();
      expect(diagnostic.raw).toBeUndefined();
      await expectLogToContain(root, "WARN");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it("keeps diagnostics in memory when background log writes fail", async () => {
    const { root, paths } = await makeLoggerPaths();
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
