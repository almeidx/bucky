import { chmod, mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

const fsMock = vi.hoisted(() => ({
	readdirFailPaths: new Set<string>(),
}));

vi.mock("node:fs/promises", async (importOriginal) => {
	const actual = await importOriginal<typeof import("node:fs/promises")>();
	return {
		...actual,
		readdir: vi.fn<(...args: unknown[]) => Promise<unknown>>(async (...args: unknown[]) => {
			const [path] = args;
			if (typeof path === "string" && fsMock.readdirFailPaths.has(path)) {
				throw Object.assign(new Error("log directory scan failed"), { code: "EACCES" });
			}
			return Reflect.apply(actual.readdir, actual, args) as Promise<unknown>;
		}),
	};
});

import type { AppPaths } from "../app/paths.js";
import { nextTick } from "../asyncTestHarness.js";
import { tempAppPaths } from "../storage/tempAppPathsTestHarness.js";
import { Logger, warnBestEffort, type WarningLogger } from "./logger.js";

const OVERSIZED_LOG_BODY = "current".repeat(350_000);

describe("Logger", () => {
	afterEach(() => {
		vi.useRealTimers();
		fsMock.readdirFailPaths.clear();
	});

	describe("writing", () => {
		it("writes redacted warnings, verbose debug lines, diagnostics, and crash logs", async () => {
			await withLoggerPaths(async ({ root, paths }) => {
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
			});
		});

		it("repairs permissive existing log file permissions before appending", async () => {
			await withLoggerPaths(async ({ root, paths }) => {
				const logFile = join(root, "bucky.log");
				await writeFile(logFile, "existing\n");
				await chmod(logFile, 0o644);
				const logger = new Logger(paths);

				await logger.warn("after permission repair");

				expect((await stat(logFile)).mode & 0o777).toBe(0o600);
				expect(await readFile(logFile, "utf8")).toContain("after permission repair");
			});
		});

		it("keeps same-millisecond crash reports in separate redacted files", async () => {
			await withLoggerPaths(async ({ paths }) => {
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
				await expect(readFile(firstCrashFile, "utf8")).resolves.not.toContain("FIRST_SECRET_SHOULD_NOT_APPEAR");
				await expect(readFile(secondCrashFile, "utf8")).resolves.not.toContain("SECOND_SECRET_SHOULD_NOT_APPEAR");

				vi.useRealTimers();
			});
		});
	});

	describe("rotation", () => {
		it("rotates oversized log files before appending", async () => {
			await withLoggerPaths(async ({ root, paths }) => {
				await writeFile(join(root, "bucky.log"), "x".repeat(2 * 1024 * 1024));
				await chmod(join(root, "bucky.log"), 0o644);
				const logger = new Logger(paths);

				await logger.warn("after rotation");

				expect((await stat(join(root, "bucky.1.log"))).size).toBe(2 * 1024 * 1024);
				expect((await stat(join(root, "bucky.1.log"))).mode & 0o777).toBe(0o600);
				expect(await readFile(join(root, "bucky.log"), "utf8")).toContain("after rotation");
			});
		});

		it("keeps only the configured rotated log count in numeric order", async () => {
			await withLoggerPaths(async ({ root, paths }) => {
				await writeFile(join(root, "bucky.log"), OVERSIZED_LOG_BODY);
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
			});
		});

		it("keeps logging when rotated cleanup targets are directories", async () => {
			await withLoggerPaths(async ({ root, paths }) => {
				await writeFile(join(root, "bucky.log"), OVERSIZED_LOG_BODY);
				for (const index of [1, 2, 3, 4, 5, 6]) {
					const rotatedDirectory = join(root, `bucky.${index}.log`);
					await mkdir(rotatedDirectory);
					await writeFile(join(rotatedDirectory, "keep"), `rotated-${index}`);
				}
				const logger = new Logger(paths);

				await logger.warn("after blocked rotation");

				expect(await readFile(join(root, "bucky.log"), "utf8")).toContain("after blocked rotation");
				expect(await readFile(join(root, "bucky.6.log", "keep"), "utf8")).toBe("rotated-6");
			});
		});

		it("keeps logging when rotated-log cleanup cannot scan the log directory", async () => {
			await withLoggerPaths(async ({ root, paths }) => {
				fsMock.readdirFailPaths.add(root);
				await writeFile(join(root, "bucky.log"), OVERSIZED_LOG_BODY);
				await chmod(join(root, "bucky.log"), 0o644);
				const logger = new Logger(paths);

				await logger.warn("after failed rotation scan");

				expect(await readFile(join(root, "bucky.1.log"), "utf8")).toContain("current");
				expect(await readFile(join(root, "bucky.log"), "utf8")).toContain("after failed rotation scan");
			});
		});
	});

	describe("diagnostics", () => {
		it("records diagnostics without raw detail", async () => {
			await withLoggerPaths(async ({ root, paths }) => {
				const logger = new Logger(paths);

				const diagnostic = logger.addDiagnostic({
					operation: "list",
					message: "safe diagnostic",
				});

				expect(diagnostic.raw).toBeUndefined();
				await expectLogToContain(root, "safe diagnostic");
			});
		});

		it("redacts diagnostic fields and drops implausible metadata", async () => {
			await withLoggerPaths(async ({ root, paths }) => {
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
			});
		});

		it("keeps surrounding whitespace in diagnostic operation and message text", async () => {
			await withLoggerPaths(async ({ root, paths }) => {
				const logger = new Logger(paths);

				const diagnostic = logger.addDiagnostic({
					operation: "  list prefix \n",
					message: "\tpadded message  ",
				});

				expect(diagnostic.operation).toBe("  list prefix \n");
				expect(diagnostic.message).toBe("\tpadded message  ");
				await expectLogToContain(root, "\tpadded message  ");
			});
		});

		it("drops blank and malformed optional diagnostic text fields", async () => {
			await withLoggerPaths(async ({ root, paths }) => {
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
			});
		});

		it("keeps diagnostics in memory when background log writes fail", async () => {
			await withLoggerPaths(async ({ root, paths }) => {
				const logger = new Logger(paths);
				await rm(root, { recursive: true, force: true });

				await withUnhandledRejections(async (unhandled) => {
					const diagnostic = logger.addDiagnostic({
						operation: "list",
						message: "log path disappeared",
					});
					await nextTick();

					expect(diagnostic.message).toBe("log path disappeared");
					expect(logger.diagnostics).toEqual([diagnostic]);
					expect(unhandled).toEqual([]);
				});
			});
		});
	});

	describe("warnBestEffort", () => {
		it.each([
			{
				failureMode: "rejected",
				message: "Failed to persist recent operation reports",
				detail: new Error("original failure"),
				warn: async (): Promise<void> => {
					throw new Error("log write failed");
				},
			},
			{
				failureMode: "thrown",
				message: "Failed to sweep partial files",
				detail: new Error("startup sweep failed"),
				warn: (): void => {
					throw new Error("log path unavailable");
				},
			},
		])("contains $failureMode best-effort warning writes", async ({ message, detail, warn }) => {
			await withUnhandledRejections(async (unhandled) => {
				const logger: WarningLogger = { warn: vi.fn<WarningLogger["warn"]>(warn) };

				expect(() => warnBestEffort(logger, message, detail)).not.toThrow();
				await nextTick();

				expect(logger.warn).toHaveBeenCalledWith(message, detail);
				expect(unhandled).toEqual([]);
			});
		});
	});
});

async function withLoggerPaths(run: (context: { root: string; paths: AppPaths }) => Promise<void>): Promise<void> {
	const context = await tempAppPaths("bucky-logger-");
	try {
		await run(context);
	} finally {
		await rm(context.root, { recursive: true, force: true });
	}
}

async function withUnhandledRejections(run: (unhandled: unknown[]) => Promise<void>): Promise<void> {
	const unhandled: unknown[] = [];
	const onUnhandled = (reason: unknown): void => {
		unhandled.push(reason);
	};
	process.on("unhandledRejection", onUnhandled);
	try {
		await run(unhandled);
	} finally {
		process.off("unhandledRejection", onUnhandled);
	}
}

async function expectLogToContain(root: string, text: string): Promise<void> {
	while (true) {
		try {
			if ((await readFile(join(root, "bucky.log"), "utf8")).includes(text)) {
				return;
			}
		} catch {
			// The diagnostic write is intentionally fire-and-forget.
		}
		await nextTick();
	}
}
