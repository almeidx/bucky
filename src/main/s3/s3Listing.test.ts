import { beforeEach, describe, expect, it } from "vitest";
import type { ConnectionId } from "../../shared/types.js";
import { awsMock, createAdapter, resetS3AdapterTestHarnessMocks } from "./s3AdapterTestHarness.js";

function commandName(callIndex = 0): string | undefined {
	return awsMock.send.mock.calls[callIndex]?.[0]?.constructor.name;
}

function commandInput(callIndex = 0): unknown {
	return awsMock.send.mock.calls[callIndex]?.[0]?.input;
}

function commandOptions(callIndex = 0): unknown {
	return awsMock.send.mock.calls[callIndex]?.[1];
}

async function collectRecursive<T>(items: AsyncIterable<T>): Promise<T[]> {
	const collected: T[] = [];
	for await (const item of items) {
		collected.push(item);
	}
	return collected;
}

describe("S3 object recursive listing operation", () => {
	let adapter: Awaited<ReturnType<typeof createAdapter>>;

	beforeEach(async () => {
		resetS3AdapterTestHarnessMocks();
		adapter = await createAdapter();
	});

	it("lists recursively across continuation tokens", async () => {
		awsMock.send
			.mockResolvedValueOnce({
				Contents: [{ Key: "logs/a.txt", Size: 1 }],
				NextContinuationToken: "next",
			})
			.mockResolvedValueOnce({
				Contents: [{ Key: "logs/b.txt", Size: 2 }],
			});

		const objects = await collectRecursive(adapter.listObjectsRecursive("conn" as ConnectionId, "bucket", "logs/"));

		expect(objects.map((object) => object.key)).toEqual(["logs/a.txt", "logs/b.txt"]);
		expect(commandInput(1)).toEqual(
			expect.objectContaining({
				Bucket: "bucket",
				Prefix: "logs/",
				ContinuationToken: "next",
			}),
		);
	});

	it("normalizes recursive list identity before provider reads", async () => {
		awsMock.send.mockResolvedValueOnce({
			Contents: [{ Key: " prefix/a.txt", Size: 1 }],
		});

		const objects = await collectRecursive(
			adapter.listObjectsRecursive(" conn " as ConnectionId, " bucket ", " prefix/"),
		);

		expect(objects.map((object) => object.key)).toEqual([" prefix/a.txt"]);
		expect(commandName()).toBe("ListObjectsV2Command");
		expect(commandInput()).toEqual(
			expect.objectContaining({
				Bucket: "bucket",
				Prefix: " prefix/",
			}),
		);
	});

	it("rejects malformed recursive list identity before provider reads", async () => {
		await expect(
			collectRecursive(adapter.listObjectsRecursive(" " as ConnectionId, "bucket", "logs/")),
		).rejects.toThrow("Connection id must not be empty.");
		await expect(
			collectRecursive(adapter.listObjectsRecursive("conn" as ConnectionId, null as unknown as string, "logs/")),
		).rejects.toThrow("Bucket must be a string.");
		await expect(
			collectRecursive(adapter.listObjectsRecursive("conn" as ConnectionId, "bucket", 123 as unknown as string)),
		).rejects.toThrow("Prefix must be a string.");

		expect(adapter.configStoreMock.findConnection).not.toHaveBeenCalled();
		expect(adapter.secretStoreMock.loadSecret).not.toHaveBeenCalled();
		expect(awsMock.clientConfigs).toEqual([]);
		expect(awsMock.send).not.toHaveBeenCalled();
	});

	it("stops recursive listing when provider continuation tokens are malformed", async () => {
		awsMock.send
			.mockResolvedValueOnce({
				Contents: [{ Key: "logs/a.txt", Size: 1 }],
				NextContinuationToken: 123,
			})
			.mockResolvedValueOnce({
				Contents: [{ Key: "logs/b.txt", Size: 2 }],
			});

		const objects = await collectRecursive(adapter.listObjectsRecursive("conn" as ConnectionId, "bucket", "logs/"));

		expect(objects.map((object) => object.key)).toEqual(["logs/a.txt"]);
		expect(awsMock.send).toHaveBeenCalledTimes(1);
	});

	it("continues recursive listing across pages without object rows", async () => {
		awsMock.send
			.mockResolvedValueOnce({
				NextContinuationToken: "next",
			})
			.mockResolvedValueOnce({
				Contents: [{ Key: "logs/final.txt", Size: 5 }],
			});

		const objects = await collectRecursive(adapter.listObjectsRecursive("conn" as ConnectionId, "bucket", "logs/"));

		expect(objects.map((object) => object.key)).toEqual(["logs/final.txt"]);
		expect(commandInput(1)).toEqual(
			expect.objectContaining({
				Bucket: "bucket",
				Prefix: "logs/",
				ContinuationToken: "next",
			}),
		);
	});

	it("keeps recursive list rows when provider timestamps are malformed", async () => {
		awsMock.send.mockResolvedValueOnce({
			Contents: [
				{ Size: 9 },
				{ Key: "", Size: 1 },
				{
					Key: "logs/bad-string.txt",
					Size: "1" as unknown as number,
					ETag: " \t ",
					LastModified: "not-a-date" as unknown as Date,
				},
				{ Key: "logs/bad-date.txt", Size: Number.NaN, LastModified: new Date(Number.NaN) },
				{ Key: "logs/good.txt", LastModified: new Date("2026-06-06T00:00:00.000Z") },
			],
		});

		const objects = await collectRecursive(adapter.listObjectsRecursive("conn" as ConnectionId, "bucket", "logs/"));

		expect(objects.map((object) => [object.key, object.size, object.etag, object.lastModified])).toEqual([
			["logs/bad-string.txt", undefined, undefined, undefined],
			["logs/bad-date.txt", undefined, undefined, undefined],
			["logs/good.txt", undefined, undefined, "2026-06-06T00:00:00.000Z"],
		]);
	});

	it("passes abort signals through recursive listing SDK calls", async () => {
		const controller = new AbortController();
		awsMock.send.mockResolvedValueOnce({
			Contents: [{ Key: "logs/a.txt", Size: 1 }],
		});

		const objects = await collectRecursive(
			adapter.listObjectsRecursive("conn" as ConnectionId, "bucket", "logs/", {
				abortSignal: controller.signal,
			}),
		);

		expect(objects.map((object) => object.key)).toEqual(["logs/a.txt"]);
		expect(commandOptions()).toEqual({ abortSignal: controller.signal });
	});

	it("stops recursive listing before requests when already aborted", async () => {
		const controller = new AbortController();
		controller.abort();

		const objects = await collectRecursive(
			adapter.listObjectsRecursive("conn" as ConnectionId, "bucket", "logs/", {
				abortSignal: controller.signal,
			}),
		);

		expect(objects).toEqual([]);
		expect(adapter.configStoreMock.findConnection).not.toHaveBeenCalled();
		expect(adapter.secretStoreMock.loadSecret).not.toHaveBeenCalled();
		expect(awsMock.clientConfigs).toEqual([]);
		expect(awsMock.send).not.toHaveBeenCalled();
	});

	it("stops recursive listing between yielded rows when aborted", async () => {
		const controller = new AbortController();
		awsMock.send.mockResolvedValueOnce({
			Contents: [
				{ Key: "logs/a.txt", Size: 1 },
				{ Key: "logs/b.txt", Size: 2 },
			],
		});

		const keys: string[] = [];
		for await (const object of adapter.listObjectsRecursive("conn" as ConnectionId, "bucket", "logs/", {
			abortSignal: controller.signal,
		})) {
			keys.push(object.key);
			controller.abort();
		}

		expect(keys).toEqual(["logs/a.txt"]);
	});

	it("stops recursive listing before fetching the next page when aborted after a page", async () => {
		const controller = new AbortController();
		awsMock.send
			.mockResolvedValueOnce({
				Contents: [{ Key: "logs/a.txt", Size: 1 }],
				NextContinuationToken: "next",
			})
			.mockResolvedValueOnce({
				Contents: [{ Key: "logs/b.txt", Size: 2 }],
			});

		const keys: string[] = [];
		for await (const object of adapter.listObjectsRecursive("conn" as ConnectionId, "bucket", "logs/", {
			abortSignal: controller.signal,
		})) {
			keys.push(object.key);
			controller.abort();
		}

		expect(keys).toEqual(["logs/a.txt"]);
		expect(awsMock.send).toHaveBeenCalledTimes(1);
	});
});

describe("S3 folder size operation", () => {
	beforeEach(() => {
		resetS3AdapterTestHarnessMocks();
	});

	it("sums object sizes from a recursive prefix listing", async () => {
		const adapter = await createAdapter();
		awsMock.send.mockResolvedValueOnce({
			Contents: [{ Key: "logs/a.txt", Size: 100 }, { Key: "logs/b.txt", Size: 250 }, { Key: "logs/unknown.txt" }],
		});

		await expect(
			adapter.calculateFolderSize({ connectionId: "conn" as ConnectionId, bucket: "bucket", prefix: "logs/" }),
		).resolves.toEqual({
			bucket: "bucket",
			prefix: "logs/",
			objectCount: 3,
			totalBytes: 350,
		});
		expect(commandName()).toBe("ListObjectsV2Command");
		expect(commandInput()).toEqual(expect.objectContaining({ Bucket: "bucket", Prefix: "logs/" }));
		expect(commandOptions()).toEqual({ abortSignal: undefined });
	});
});
