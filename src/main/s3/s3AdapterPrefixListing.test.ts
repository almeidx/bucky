import { beforeEach, describe, expect, it } from "vitest";
import type { ConnectionId, ListPrefixInput } from "../../shared/types.js";
import { awsMock, createAdapter, resetS3AdapterTestHarnessMocks } from "./s3AdapterTestHarness.js";

const listRequest = (patch: Partial<ListPrefixInput> = {}): ListPrefixInput => ({
	connectionId: "conn" as ConnectionId,
	bucket: "bucket",
	prefix: "",
	...patch,
});

describe("S3Adapter prefix listing", () => {
	beforeEach(() => {
		resetS3AdapterTestHarnessMocks();
	});

	it("lists prefixes and objects as Bucky rows", async () => {
		const adapter = await createAdapter();
		awsMock.send.mockResolvedValueOnce({
			CommonPrefixes: [{ Prefix: "configs/" }, { Prefix: "" }, {}],
			Contents: [
				{
					Key: "manifest.json",
					Size: 12,
					LastModified: new Date("2026-06-05T03:15:00.000Z"),
					ETag: ' "d41d8cd98f00b204e9800998ecf8427e" ',
					StorageClass: " STANDARD ",
				},
				{ Key: "odd.bin", Size: -1, LastModified: "2026-06-05T03:15:00.000Z", ETag: 7 },
				{ Size: 3 },
			],
			IsTruncated: false,
		});

		const result = await adapter.listPrefix(listRequest());

		expect(result.rows).toEqual([
			expect.objectContaining({ id: "prefix:configs/", type: "prefix", key: "configs/", displayName: "configs" }),
			expect.objectContaining({
				id: "object:manifest.json",
				type: "object",
				key: "manifest.json",
				displayName: "manifest.json",
				size: 12,
				lastModified: "2026-06-05T03:15:00.000Z",
				etag: '"d41d8cd98f00b204e9800998ecf8427e"',
				storageClass: "STANDARD",
			}),
			expect.objectContaining({ id: "object:odd.bin", type: "object", key: "odd.bin" }),
		]);
		expect(result.rows[2]).toMatchObject({ size: undefined, lastModified: undefined, etag: undefined });
	});

	it("lists provider prefixes when object rows are omitted", async () => {
		const adapter = await createAdapter();
		awsMock.send.mockResolvedValueOnce({
			CommonPrefixes: [{ Prefix: "logs/" }],
			IsTruncated: false,
		});

		const result = await adapter.listPrefix(listRequest());

		expect(result).toEqual(
			expect.objectContaining({
				loadedCount: 1,
				statusMessage: "End of prefix.",
			}),
		);
		expect(result.rows.map((row) => [row.type, row.key])).toEqual([["prefix", "logs/"]]);
	});

	it("hides self-referential folder rows for the current prefix", async () => {
		const adapter = await createAdapter();
		awsMock.send.mockResolvedValueOnce({
			CommonPrefixes: [{ Prefix: "logs/" }, { Prefix: "logs/daily/" }],
			Contents: [
				{ Key: "logs/", Size: 0 },
				{ Key: "logs/readme.txt", Size: 12 },
			],
			IsTruncated: false,
		});

		const result = await adapter.listPrefix(listRequest({ prefix: "logs/" }));

		expect(result.rows.map((row) => [row.type, row.key, row.displayName])).toEqual([
			["prefix", "logs/daily/", "daily"],
			["object", "logs/readme.txt", "readme.txt"],
		]);
		expect(result.loadedCount).toBe(2);
	});

	it("keeps implied prefixes and zero-byte folder markers as distinct rows", async () => {
		const adapter = await createAdapter();
		awsMock.send.mockResolvedValueOnce({
			CommonPrefixes: [{ Prefix: "foo/" }],
			Contents: [
				{
					Key: "foo",
					Size: 4,
				},
				{
					Key: "foo/",
					Size: 0,
				},
			],
			IsTruncated: false,
		});

		const result = await adapter.listPrefix(listRequest());

		expect(result.rows.map((row) => [row.type, row.key, row.displayName])).toEqual([
			["prefix", "foo/", "foo"],
			["object", "foo", "foo"],
			["folder-marker", "foo/", "foo"],
		]);
	});

	it.each([
		{
			label: "usable continuation tokens",
			response: {
				IsTruncated: true,
				NextContinuationToken: " next-page ",
			},
			expected: {
				continuationToken: "next-page",
				isTruncated: true,
				statusMessage: "More rows available.",
			},
		},
		{
			label: "malformed truncation flags",
			response: {
				IsTruncated: "true" as unknown as boolean,
				NextContinuationToken: "next-page",
			},
			expected: {
				continuationToken: undefined,
				isTruncated: false,
				statusMessage: "End of prefix.",
			},
		},
		{
			label: "malformed continuation tokens",
			response: {
				IsTruncated: true,
				NextContinuationToken: 123,
			},
			expected: {
				continuationToken: undefined,
				isTruncated: false,
				statusMessage: "Provider did not return a usable continuation token.",
			},
		},
	])("reports prefix paging status for $label", async ({ response, expected }) => {
		const adapter = await createAdapter();
		awsMock.send.mockResolvedValueOnce({
			CommonPrefixes: [],
			Contents: [{ Key: "manifest.json", Size: 12 }],
			...response,
		});

		const result = await adapter.listPrefix(listRequest());

		expect(result).toEqual(expect.objectContaining(expected));
	});

	it("uses remembered per-bucket regions for bucket-scoped clients", async () => {
		const adapter = await createAdapter(
			{},
			{
				region: "us-east-1",
				bucketRegions: {
					bucket: "eu-west-1",
				},
			},
		);
		awsMock.send.mockResolvedValueOnce({
			Contents: [],
			IsTruncated: false,
		});

		await adapter.listPrefix(listRequest());

		expect((awsMock.clientConfigs[0] as { region?: string }).region).toBe("eu-west-1");
	});

	it("passes abort signals to prefix list requests", async () => {
		const adapter = await createAdapter();
		const controller = new AbortController();
		awsMock.send.mockResolvedValueOnce({
			CommonPrefixes: [],
			Contents: [],
			IsTruncated: false,
		});

		await adapter.listPrefix(listRequest(), { abortSignal: controller.signal });

		expect(awsMock.send.mock.calls[0]?.[1]).toEqual({ abortSignal: controller.signal });
	});

	it("normalizes prefix list identity before provider reads", async () => {
		const adapter = await createAdapter();
		awsMock.send.mockResolvedValueOnce({
			CommonPrefixes: [{ Prefix: " folder/child/" }],
			Contents: [{ Key: " folder/object.txt", Size: 12 }],
			IsTruncated: false,
		});

		const result = await adapter.listPrefix({
			connectionId: " conn " as ConnectionId,
			bucket: " bucket ",
			prefix: " folder/",
			continuationToken: " token ",
		});

		expect(result).toEqual(
			expect.objectContaining({
				bucket: "bucket",
				prefix: " folder/",
				loadedCount: 2,
			}),
		);
		expect(awsMock.send.mock.calls[0]?.[0]?.constructor.name).toBe("ListObjectsV2Command");
		expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual(
			expect.objectContaining({
				Bucket: "bucket",
				Prefix: " folder/",
				ContinuationToken: "token",
			}),
		);
		expect(adapter.loggerMock.addDiagnostic).toHaveBeenCalledWith(
			expect.objectContaining({
				connectionId: "conn",
				bucket: "bucket",
				message: expect.stringContaining("bucket/"),
			}),
		);
	});

	it("records retry counts from provider attempt metadata in failed prefix diagnostics", async () => {
		const adapter = await createAdapter();
		awsMock.send.mockRejectedValueOnce({
			name: "SlowDown",
			message: "retry later",
			$metadata: {
				httpStatusCode: 503,
				requestId: "REQ123",
				attempts: 4,
			},
		});

		await expect(adapter.listPrefix(listRequest())).rejects.toEqual(
			expect.objectContaining({ category: "throttling" }),
		);

		expect(adapter.loggerMock.addDiagnostic).toHaveBeenCalledWith(
			expect.objectContaining({
				operation: "list-prefix",
				providerRequestId: "REQ123",
				retryCount: 3,
			}),
		);
	});

	it.each([
		{
			label: "non-object prefix list inputs",
			input: null as unknown as ListPrefixInput,
			message: "Prefix list input must be an object.",
		},
		{
			label: "non-string prefixes",
			input: {
				connectionId: "conn" as ConnectionId,
				bucket: "bucket",
				prefix: 123,
			} as unknown as ListPrefixInput,
			message: "Prefix must be a string.",
		},
		{
			label: "blank continuation tokens",
			input: {
				connectionId: "conn" as ConnectionId,
				bucket: "bucket",
				prefix: "logs/",
				continuationToken: " ",
			},
			message: "Continuation token must be a non-empty string.",
		},
	])("rejects $label before provider reads", async ({ input, message }) => {
		const adapter = await createAdapter();

		await expect(adapter.listPrefix(input)).rejects.toThrow(message);

		expect(adapter.configStoreMock.findConnection).not.toHaveBeenCalled();
		expect(adapter.secretStoreMock.loadSecret).not.toHaveBeenCalled();
		expect(awsMock.clientConfigs).toEqual([]);
		expect(awsMock.send).not.toHaveBeenCalled();
	});
});
