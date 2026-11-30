import { Readable } from "node:stream";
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

describe("S3 create object operation", () => {
	let adapter: Awaited<ReturnType<typeof createAdapter>>;

	beforeEach(async () => {
		resetS3AdapterTestHarnessMocks();
		adapter = await createAdapter();
	});

	it("creates an exact trailing-slash folder marker without overwrite", async () => {
		awsMock.send.mockResolvedValueOnce({ ETag: '"folder-etag"' });

		const row = await adapter.createObject({
			connectionId: " conn " as ConnectionId,
			bucket: " bucket ",
			prefix: "projects/",
			name: "notes",
			kind: "folder",
			conflictPolicy: "cancel",
		});

		expect(commandName()).toBe("PutObjectCommand");
		expect(commandInput()).toEqual({
			Bucket: "bucket",
			Key: "projects/notes/",
			Body: "",
			ContentLength: 0,
			ContentType: undefined,
			IfNoneMatch: "*",
		});
		expect(row).toEqual({
			id: "prefix:projects/notes/",
			type: "prefix",
			key: "projects/notes/",
			displayName: "notes",
			size: 0,
			etag: '"folder-etag"',
			contentType: undefined,
			lastModified: undefined,
			storageClass: undefined,
		});
	});

	it("creates a zero-byte text object with its content type", async () => {
		awsMock.send.mockResolvedValueOnce({});

		const row = await adapter.createObject({
			connectionId: "conn" as ConnectionId,
			bucket: "bucket",
			prefix: "",
			name: "notes.txt",
			kind: "text-file",
			conflictPolicy: "cancel",
		});

		expect(commandInput()).toEqual({
			Bucket: "bucket",
			Key: "notes.txt",
			Body: "",
			ContentLength: 0,
			ContentType: "text/plain; charset=utf-8",
			IfNoneMatch: "*",
		});
		expect(row).toEqual(
			expect.objectContaining({
				id: "object:notes.txt",
				type: "object",
				key: "notes.txt",
				size: 0,
				contentType: "text/plain; charset=utf-8",
			}),
		);
	});

	it("reports an atomic conditional conflict without changing the existing object", async () => {
		awsMock.send.mockRejectedValueOnce({
			name: "PreconditionFailed",
			message: "At least one condition failed",
			$metadata: { httpStatusCode: 412, requestId: "REQ-CONFLICT" },
		});

		await expect(
			adapter.createObject({
				connectionId: "conn" as ConnectionId,
				bucket: "bucket",
				prefix: "",
				name: "notes.txt",
				kind: "text-file",
				conflictPolicy: "cancel",
			}),
		).rejects.toEqual(
			expect.objectContaining({
				category: "precondition-failed",
				title: "Name already exists",
				message: "A file named “notes.txt” already exists in this location.",
				providerRequestId: "REQ-CONFLICT",
			}),
		);
	});

	it.each([
		{ label: "names containing a slash", patch: { name: "nested/name" }, message: "Names cannot contain a slash." },
		{
			label: "conflict policies other than cancel",
			patch: { conflictPolicy: "overwrite" as "cancel" },
			message: "Create object conflict policy must be cancel.",
		},
	])("rejects $label before the provider write", async ({ patch, message }) => {
		await expect(
			adapter.createObject({
				connectionId: "conn" as ConnectionId,
				bucket: "bucket",
				prefix: "",
				name: "notes",
				kind: "folder",
				conflictPolicy: "cancel",
				...patch,
			}),
		).rejects.toThrow(message);

		expect(awsMock.send).not.toHaveBeenCalled();
	});
});

describe("S3 object put operation", () => {
	let adapter: Awaited<ReturnType<typeof createAdapter>>;

	beforeEach(async () => {
		resetS3AdapterTestHarnessMocks();
		adapter = await createAdapter();
	});

	it("normalizes upload identity before SDK put object", async () => {
		const controller = new AbortController();
		const body = Readable.from(["hello"]);
		awsMock.send.mockResolvedValueOnce({});

		await adapter.putObject({
			connectionId: " conn " as ConnectionId,
			bucket: " bucket ",
			key: " folder/upload.txt ",
			body,
			size: 5,
			abortSignal: controller.signal,
		});

		expect(commandName()).toBe("PutObjectCommand");
		expect(commandInput()).toEqual({
			Bucket: "bucket",
			Key: " folder/upload.txt ",
			Body: body,
			ContentLength: 5,
		});
		expect(commandOptions()).toEqual({ abortSignal: controller.signal });
	});

	it("allows uploads without a known content length", async () => {
		const body = Readable.from(["hello"]);
		awsMock.send.mockResolvedValueOnce({});

		await adapter.putObject({
			connectionId: "conn" as ConnectionId,
			bucket: "bucket",
			key: "streamed.txt",
			body,
		});

		expect(commandName()).toBe("PutObjectCommand");
		expect(commandInput()).toEqual({
			Bucket: "bucket",
			Key: "streamed.txt",
			Body: body,
			ContentLength: undefined,
		});
	});

	it("rejects malformed upload bodies and sizes before SDK put object", async () => {
		await expect(
			adapter.putObject({
				connectionId: "conn" as ConnectionId,
				bucket: "bucket",
				key: "upload.txt",
				body: "not-stream" as unknown as Readable,
			}),
		).rejects.toThrow("Upload body must be a readable stream.");
		await expect(
			adapter.putObject({
				connectionId: "conn" as ConnectionId,
				bucket: "bucket",
				key: "upload.txt",
				body: Readable.from(["hello"]),
				size: -1,
			}),
		).rejects.toThrow("Upload size must be a non-negative number.");
		await expect(
			adapter.putObject({
				connectionId: "conn" as ConnectionId,
				bucket: "bucket",
				key: "upload.txt",
				body: Readable.from(["hello"]),
				size: Number.NaN,
			}),
		).rejects.toThrow("Upload size must be a non-negative number.");

		expect(adapter.configStoreMock.findConnection).not.toHaveBeenCalled();
		expect(adapter.secretStoreMock.loadSecret).not.toHaveBeenCalled();
		expect(awsMock.clientConfigs).toEqual([]);
		expect(awsMock.send).not.toHaveBeenCalled();
	});
});

describe("S3 object delete operation", () => {
	let adapter: Awaited<ReturnType<typeof createAdapter>>;

	beforeEach(async () => {
		resetS3AdapterTestHarnessMocks();
		adapter = await createAdapter();
	});

	it("batches delete requests and returns per-key success outcomes", async () => {
		awsMock.send.mockResolvedValue({});

		const outcomes = await adapter.deleteObjects(
			"conn" as ConnectionId,
			"bucket",
			Array.from({ length: 1001 }, (_, index) => `key-${index}`),
		);

		expect(commandName(0)).toBe("DeleteObjectsCommand");
		expect((commandInput(0) as { Delete: { Objects: unknown[] } }).Delete.Objects).toHaveLength(1000);
		expect((commandInput(1) as { Delete: { Objects: unknown[] } }).Delete.Objects).toHaveLength(1);
		expect(outcomes).toHaveLength(1001);
		expect(outcomes[0]).toEqual(expect.objectContaining({ key: "key-0", status: "succeeded" }));
	});

	it("returns per-key outcomes for partial delete batch errors", async () => {
		awsMock.send.mockResolvedValueOnce({
			Errors: [
				{
					Key: "blocked.txt",
					Code: "AccessDenied",
					Message: "Access denied",
				},
			],
		});

		const outcomes = await adapter.deleteObjects("conn" as ConnectionId, "bucket", ["ok.txt", "blocked.txt"]);

		expect(outcomes).toEqual([
			expect.objectContaining({
				key: "ok.txt",
				status: "succeeded",
			}),
			expect.objectContaining({
				key: "blocked.txt",
				status: "failed",
				error: expect.objectContaining({
					category: "access-denied",
					hint: expect.stringContaining("s3:DeleteObject"),
				}),
			}),
		]);
	});

	it("ignores malformed delete batch errors that do not identify a key", async () => {
		awsMock.send.mockResolvedValueOnce({
			Errors: [
				{
					Code: "AccessDenied",
					Message: "Missing key in provider error",
				},
				{
					Key: 123,
					Code: "AccessDenied",
					Message: "Non-string key in provider error",
				},
			],
		});

		const outcomes = await adapter.deleteObjects("conn" as ConnectionId, "bucket", ["first.txt", "second.txt"]);

		expect(outcomes).toEqual([
			{
				key: "first.txt",
				status: "succeeded",
				message: "Delete request completed.",
			},
			{
				key: "second.txt",
				status: "succeeded",
				message: "Delete request completed.",
			},
		]);
	});

	it("falls back for malformed delete batch error messages", async () => {
		awsMock.send.mockResolvedValueOnce({
			Errors: [
				{
					Key: "blocked.txt",
					Code: 123,
					Message: ["bad"],
				},
			],
		});

		const outcomes = await adapter.deleteObjects("conn" as ConnectionId, "bucket", ["ok.txt", "blocked.txt"]);

		expect(outcomes).toEqual([
			expect.objectContaining({
				key: "ok.txt",
				status: "succeeded",
			}),
			expect.objectContaining({
				key: "blocked.txt",
				status: "failed",
				message: "Delete failed for blocked.txt.",
			}),
		]);
	});

	it("passes abort signals through delete SDK calls", async () => {
		const controller = new AbortController();
		awsMock.send.mockResolvedValue({});

		await adapter.deleteObjects("conn" as ConnectionId, "bucket", ["a.txt"], {
			abortSignal: controller.signal,
		});

		expect(commandOptions()).toEqual({ abortSignal: controller.signal });
	});

	it("normalizes delete identity before SDK delete", async () => {
		awsMock.send.mockResolvedValueOnce({});

		const outcomes = await adapter.deleteObjects(" conn " as ConnectionId, " bucket ", [" a.txt ", "folder/b.txt"]);

		expect(outcomes).toEqual([
			{
				key: " a.txt ",
				status: "succeeded",
				message: "Delete request completed.",
			},
			{
				key: "folder/b.txt",
				status: "succeeded",
				message: "Delete request completed.",
			},
		]);
		expect(commandName()).toBe("DeleteObjectsCommand");
		expect(commandInput()).toEqual(
			expect.objectContaining({
				Bucket: "bucket",
				Delete: {
					Objects: [{ Key: " a.txt " }, { Key: "folder/b.txt" }],
					Quiet: false,
				},
			}),
		);
	});

	it("rejects malformed delete identity before SDK delete", async () => {
		await expect(adapter.deleteObjects(" " as ConnectionId, "bucket", ["a.txt"])).rejects.toThrow(
			"Connection id must not be empty.",
		);
		await expect(adapter.deleteObjects("conn" as ConnectionId, {} as unknown as string, ["a.txt"])).rejects.toThrow(
			"Bucket must be a string.",
		);
		await expect(
			adapter.deleteObjects("conn" as ConnectionId, "bucket", "a.txt" as unknown as string[]),
		).rejects.toThrow("Delete keys must be an array.");
		await expect(adapter.deleteObjects("conn" as ConnectionId, "bucket", [])).rejects.toThrow(
			"Delete keys must not be empty.",
		);
		await expect(adapter.deleteObjects("conn" as ConnectionId, "bucket", [123 as unknown as string])).rejects.toThrow(
			"Object key must be a string.",
		);

		expect(adapter.configStoreMock.findConnection).not.toHaveBeenCalled();
		expect(adapter.secretStoreMock.loadSecret).not.toHaveBeenCalled();
		expect(awsMock.clientConfigs).toEqual([]);
		expect(awsMock.send).not.toHaveBeenCalled();
	});
});
