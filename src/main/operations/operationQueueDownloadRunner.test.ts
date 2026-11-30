import { mkdtemp, realpath, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
/* oxlint-disable vitest/require-mock-type-parameters */
import { GetObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runDownloadTransfer } from "./operationQueueDownloadRunner.js";
import { makeContext, makeDownloadRuntime } from "./operationQueueDownloadRunnerTestHarness.js";
import { makePartialRegistry, makeTransfer } from "./operationQueueTestUtils.js";

describe("operationQueueDownloadRunner", () => {
	it("downloads through a part file and completes the transfer", async () => {
		const root = await realpath(await mkdtemp(join(tmpdir(), "bucky-download-runner-")));
		try {
			const send = vi.fn(async (command: unknown) => {
				if (command instanceof HeadObjectCommand) {
					return { ContentLength: 5 };
				}
				if (command instanceof GetObjectCommand) {
					return { Body: Readable.from(["hello"]) };
				}
				throw new Error("unexpected command");
			});
			const partialRegistry = makePartialRegistry();
			const runtime = makeDownloadRuntime({ send, partialRegistry });
			const transfer = makeTransfer("download", "file.txt");
			const onProgress = vi.fn();

			await runDownloadTransfer(runtime, {
				transfer,
				context: makeContext(root),
				onProgress,
			});

			const finalPath = join(root, "file.txt");
			await expect(readFile(finalPath, "utf8")).resolves.toBe("hello");
			const partPath = vi.mocked(partialRegistry.register).mock.calls[0]![0].path;
			await expect(stat(partPath)).rejects.toMatchObject({ code: "ENOENT" });
			expect(send.mock.calls.map((call) => call[0])).toEqual([
				expect.any(HeadObjectCommand),
				expect.any(GetObjectCommand),
			]);
			expect(partialRegistry.register).toHaveBeenCalledWith(
				expect.objectContaining({
					path: expect.any(String),
					dev: expect.any(String),
					ino: expect.any(String),
					birthtimeNs: expect.any(String),
				}),
			);
			expect(partialRegistry.unregister).toHaveBeenCalledWith(vi.mocked(partialRegistry.register).mock.calls[0]![0]);
			expect(transfer).toEqual(
				expect.objectContaining({
					status: "succeeded",
					destination: finalPath,
					bytesDone: 5,
					bytesTotal: 5,
					attempts: 1,
					message: "Download complete.",
				}),
			);
			expect(onProgress).toHaveBeenCalled();
			expect(runtime.deleteAbortController).toHaveBeenCalledWith(transfer.id);
		} finally {
			await rm(root, { force: true, recursive: true });
		}
	});

	it("writes through its owned handle and refuses to finalize a replacement staging path", async () => {
		const root = await mkdtemp(join(tmpdir(), "bucky-download-runner-replaced-"));
		try {
			const registry = makePartialRegistry();
			const originalPath = join(root, "original");
			const send = vi.fn(async (command: unknown) => {
				if (command instanceof HeadObjectCommand) return { ContentLength: 5 };
				const partPath = vi.mocked(registry.register).mock.calls[0]![0].path;
				await rename(partPath, originalPath);
				await writeFile(partPath, "unrelated");
				return { Body: Readable.from(["hello"]) };
			});
			const transfer = makeTransfer("download", "file.txt");
			await runDownloadTransfer(makeDownloadRuntime({ send, partialRegistry: registry }), {
				transfer,
				context: makeContext(root),
			});
			const partPath = vi.mocked(registry.register).mock.calls[0]![0].path;

			expect(transfer).toEqual(
				expect.objectContaining({
					status: "failed",
					message: "Download staging file was replaced or removed.",
				}),
			);
			expect(await readFile(partPath, "utf8")).toBe("unrelated");
			expect(await readFile(originalPath, "utf8")).toBe("hello");
			await expect(stat(join(root, "file.txt"))).rejects.toMatchObject({ code: "ENOENT" });
		} finally {
			await rm(root, { force: true, recursive: true });
		}
	});

	it("skips an existing local target before object body reads", async () => {
		const root = await realpath(await mkdtemp(join(tmpdir(), "bucky-download-runner-skip-")));
		try {
			await writeFile(join(root, "file.txt"), "existing");
			const send = vi.fn(async (command: unknown) => {
				if (command instanceof HeadObjectCommand) {
					return { ContentLength: 5 };
				}
				throw new Error("body should not be requested");
			});
			const runtime = makeDownloadRuntime({ send });
			const transfer = makeTransfer("download", "file.txt");

			await runDownloadTransfer(runtime, {
				transfer,
				context: makeContext(root, { conflictPolicy: "skip" }),
			});

			expect(send).toHaveBeenCalledOnce();
			expect(transfer).toEqual(
				expect.objectContaining({
					status: "skipped",
					message: "Skipped existing local file.",
					bytesDone: 0,
					bytesTotal: 5,
				}),
			);
			expect(runtime.partialRegistry?.register).not.toHaveBeenCalled();
			expect(runtime.deleteAbortController).toHaveBeenCalledWith(transfer.id);
		} finally {
			await rm(root, { force: true, recursive: true });
		}
	});

	it("records provider body failures and unregisters missing part files", async () => {
		const root = await realpath(await mkdtemp(join(tmpdir(), "bucky-download-runner-fail-")));
		try {
			const send = vi.fn(async (command: unknown) => {
				if (command instanceof HeadObjectCommand) {
					return { ContentLength: 5 };
				}
				throw new Error("provider denied");
			});
			const partialRegistry = makePartialRegistry();
			const runtime = makeDownloadRuntime({ send, partialRegistry });
			const transfer = makeTransfer("download", "blocked.txt");

			await runDownloadTransfer(runtime, {
				transfer,
				context: makeContext(root),
			});

			const finalPath = join(root, "blocked.txt");
			expect(transfer).toEqual(
				expect.objectContaining({
					status: "failed",
					destination: finalPath,
					message: "provider denied",
				}),
			);
			expect(transfer.error).toEqual(expect.objectContaining({ message: "provider denied" }));
			expect(partialRegistry.register).toHaveBeenCalledWith(
				expect.objectContaining({
					path: expect.any(String),
					dev: expect.any(String),
					ino: expect.any(String),
					birthtimeNs: expect.any(String),
				}),
			);
			expect(partialRegistry.unregister).toHaveBeenCalledWith(vi.mocked(partialRegistry.register).mock.calls[0]![0]);
			expect(runtime.deleteAbortController).toHaveBeenCalledWith(transfer.id);
		} finally {
			await rm(root, { force: true, recursive: true });
		}
	});
});

describe("download transfer state", () => {
	const timestamp = "2026-07-02T10:00:00.000Z";
	let root: string;

	beforeEach(async () => {
		vi.useFakeTimers({ toFake: ["Date"] });
		vi.setSystemTime(new Date(timestamp));
		root = await realpath(await mkdtemp(join(tmpdir(), "bucky-download-runner-state-")));
	});

	afterEach(async () => {
		vi.useRealTimers();
		await rm(root, { force: true, recursive: true });
	});

	function sendObject(onGet?: () => void) {
		return async (command: unknown) => {
			if (command instanceof HeadObjectCommand) return { ContentLength: 42 };
			onGet?.();
			return { Body: Readable.from([Buffer.alloc(42)]) };
		};
	}

	it("starts transfers and records provider head and destination details", async () => {
		const transfer = makeTransfer("download", "file.txt");
		let duringBodyRequest: object | undefined;
		const send = sendObject(() => {
			duringBodyRequest = { ...transfer };
		});

		await runDownloadTransfer(makeDownloadRuntime({ send }), { transfer, context: makeContext(root) });

		expect(duringBodyRequest).toEqual(
			expect.objectContaining({
				status: "running",
				startedAt: timestamp,
				attempts: 1,
				message: "Downloading.",
				bytesTotal: 42,
				destination: join(root, "file.txt"),
			}),
		);
	});

	it("marks skipped, canceled, and succeeded terminal states", async () => {
		const skipped = makeTransfer("download", "existing.txt");
		const canceled = makeTransfer("download", "existing.txt");
		const succeeded = makeTransfer("download", "file.txt");
		await writeFile(join(root, "existing.txt"), "existing");

		await runDownloadTransfer(makeDownloadRuntime({ send: sendObject() }), {
			transfer: skipped,
			context: makeContext(root, { conflictPolicy: "skip" }),
		});
		await runDownloadTransfer(makeDownloadRuntime({ send: sendObject() }), {
			transfer: canceled,
			context: makeContext(root, { conflictPolicy: "cancel" }),
		});
		await runDownloadTransfer(makeDownloadRuntime({ send: sendObject() }), {
			transfer: succeeded,
			context: makeContext(root),
		});

		expect(skipped).toEqual(
			expect.objectContaining({
				status: "skipped",
				message: "Skipped existing local file.",
				completedAt: timestamp,
			}),
		);
		expect(canceled).toEqual(
			expect.objectContaining({
				status: "canceled",
				message: "Canceled because the local file already exists.",
				completedAt: timestamp,
			}),
		);
		expect(succeeded).toEqual(
			expect.objectContaining({
				status: "succeeded",
				message: "Download complete.",
				completedAt: timestamp,
			}),
		);
	});

	it("normalizes provider errors into failed transfer state", async () => {
		const transfer = makeTransfer("download", "file.txt");
		const send = async (command: unknown) => {
			if (command instanceof HeadObjectCommand) return { ContentLength: 42 };
			throw new Error("provider denied");
		};

		await runDownloadTransfer(makeDownloadRuntime({ send }), { transfer, context: makeContext(root) });

		expect(transfer).toEqual(
			expect.objectContaining({
				status: "failed",
				message: "provider denied",
				completedAt: timestamp,
			}),
		);
		expect(transfer.error).toEqual(expect.objectContaining({ message: "provider denied" }));
	});
});
