import { mkdtemp, realpath, readFile, readdir, rename, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { GetObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TransferItem } from "../../shared/types.js";
import type { OperationQueue } from "./operationQueue.js";
import {
	bundling,
	connectionId,
	makeAdapter,
	makePartialRegistry,
	makeQueue,
	waitForReport,
} from "./operationQueueTestUtils.js";

describe("a single download transfer", () => {
	let root: string;
	let queue: OperationQueue;

	beforeEach(async () => {
		root = await realpath(await mkdtemp(join(tmpdir(), "bucky-download-runner-")));
	});

	afterEach(async () => {
		await rm(root, { force: true, recursive: true });
	});

	async function download(send: (command: unknown) => Promise<unknown>) {
		const registry = makePartialRegistry();
		queue = makeQueue(makeAdapter(bundling(send)), { partialRegistry: registry });
		const report = await queue.startDownload({
			connectionId,
			bucket: "bucket",
			keys: ["file.txt"],
			prefixes: [],
			destination: root,
			conflictPolicy: "overwrite",
		});
		await waitForReport(queue, report.id);
		return { registry, transfer: queue.transfers[0]!, report: queue.reports[0]! };
	}

	it("stages the object in an owned file, moves it into place and completes the transfer", async () => {
		let duringBodyRequest: TransferItem | undefined;
		let stagedNames: string[] = [];
		const send = vi.fn<(command: unknown) => Promise<unknown>>(async (command) => {
			if (command instanceof HeadObjectCommand) return { ContentLength: 5 };
			duringBodyRequest = { ...queue.transfers[0]! };
			stagedNames = await readdir(root);
			return { Body: Readable.from(["hello"]) };
		});

		const { registry, transfer, report } = await download(send);

		const finalPath = join(root, "file.txt");
		expect(send.mock.calls.map((call) => call[0])).toEqual([
			expect.any(HeadObjectCommand),
			expect.any(GetObjectCommand),
		]);
		expect(duringBodyRequest).toEqual(
			expect.objectContaining({
				status: "running",
				startedAt: expect.any(String),
				attempts: 1,
				message: "Downloading.",
				bytesTotal: 5,
				destination: finalPath,
			}),
		);
		// The staging file is registered as owned before the body is requested, then unregistered once renamed.
		const staged = vi.mocked(registry.register).mock.calls[0]![0];
		expect(staged).toEqual({
			path: join(root, stagedNames[0]!),
			dev: expect.any(String),
			ino: expect.any(String),
			birthtimeNs: expect.any(String),
		});
		expect(stagedNames).toHaveLength(1);
		expect(registry.unregister).toHaveBeenCalledWith(staged);
		expect(await readdir(root)).toEqual(["file.txt"]);
		expect(await readFile(finalPath, "utf8")).toBe("hello");
		expect(transfer).toEqual(
			expect.objectContaining({
				status: "succeeded",
				destination: finalPath,
				bytesDone: 5,
				bytesTotal: 5,
				attempts: 1,
				message: "Download complete.",
				completedAt: expect.any(String),
			}),
		);
		expect(report).toEqual(expect.objectContaining({ status: "succeeded", succeeded: 1 }));
	});

	it("writes through its owned handle and refuses to finalize a replacement staging path", async () => {
		const originalPath = join(root, "original");
		let partPath = "";
		const { transfer } = await download(async (command) => {
			if (command instanceof HeadObjectCommand) return { ContentLength: 5 };
			partPath = join(root, (await readdir(root))[0]!);
			await rename(partPath, originalPath);
			await writeFile(partPath, "unrelated");
			return { Body: Readable.from(["hello"]) };
		});

		expect(transfer).toEqual(
			expect.objectContaining({
				status: "failed",
				message: "Download staging file was replaced or removed.",
			}),
		);
		expect(await readFile(partPath, "utf8")).toBe("unrelated");
		expect(await readFile(originalPath, "utf8")).toBe("hello");
		await expect(stat(join(root, "file.txt"))).rejects.toMatchObject({ code: "ENOENT" });
	});

	it("fails the transfer with the provider error and removes the empty staging file", async () => {
		const { registry, transfer, report } = await download(async (command) => {
			if (command instanceof HeadObjectCommand) return { ContentLength: 5 };
			throw new Error("provider denied");
		});

		expect(transfer).toEqual(
			expect.objectContaining({
				status: "failed",
				destination: join(root, "file.txt"),
				message: "provider denied",
				error: expect.objectContaining({ message: "provider denied" }),
				completedAt: expect.any(String),
			}),
		);
		expect(registry.unregister).toHaveBeenCalledWith(vi.mocked(registry.register).mock.calls[0]![0]);
		expect(await readdir(root)).toEqual([]);
		expect(report).toEqual(
			expect.objectContaining({
				status: "failed",
				failed: 1,
				details: [expect.objectContaining({ key: "file.txt", status: "failed", message: "provider denied" })],
			}),
		);
		// A failed download is retried per transfer, never as a whole report.
		expect(report).not.toHaveProperty("retryable");
	});
});
