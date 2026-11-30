import { beforeEach, describe, expect, it } from "vitest";
import type { ConnectionId } from "../../shared/types.js";
import { awsMock, createAdapter, resetS3AdapterTestHarnessMocks } from "./s3AdapterTestHarness.js";

const regionAwareConnection = {
	region: "us-east-1",
	bucketRegions: { manual: "eu-west-1", archive: "eu-west-1" },
};

describe("S3Adapter bucket operations", () => {
	beforeEach(() => {
		resetS3AdapterTestHarnessMocks();
	});

	describe("listBuckets", () => {
		it("uses remembered bucket regions for manually pinned bucket validation", async () => {
			const adapter = await createAdapter({}, { ...regionAwareConnection, pinnedBuckets: ["manual"] });
			awsMock.send.mockResolvedValueOnce({ Buckets: [] }).mockResolvedValueOnce({});

			const result = await adapter.listBuckets("conn" as ConnectionId);

			expect(result).toEqual([
				{
					name: "manual",
					status: "verified",
					manuallyPinned: true,
				},
			]);
			expect(awsMock.clientConfigs).toEqual([
				expect.objectContaining({ region: "us-east-1" }),
				expect.objectContaining({ region: "eu-west-1" }),
			]);
			expect(awsMock.sendClientConfigs).toEqual([
				expect.objectContaining({ region: "us-east-1" }),
				expect.objectContaining({ region: "eu-west-1" }),
			]);
		});

		it("does not fall back to pinned buckets when bucket discovery fails from signature errors", async () => {
			const adapter = await createAdapter({}, { pinnedBuckets: ["manual"] });
			awsMock.send.mockRejectedValueOnce({
				name: "SignatureDoesNotMatch",
				message: "The request signature did not match.",
				$metadata: { httpStatusCode: 403, requestId: "REQ-SIG" },
			});

			await expect(adapter.listBuckets("conn" as ConnectionId)).rejects.toEqual(
				expect.objectContaining({
					name: "SignatureDoesNotMatch",
					message: "The request signature did not match.",
				}),
			);

			expect(awsMock.send.mock.calls.map((call) => call[0]?.constructor.name)).toEqual(["ListBucketsCommand"]);
		});

		it("normalizes bucket list connection ids before provider reads", async () => {
			const adapter = await createAdapter({}, { pinnedBuckets: [] });
			awsMock.send.mockResolvedValueOnce({ Buckets: [{ Name: "visible" }] });

			const result = await adapter.listBuckets(" conn " as ConnectionId);

			expect(result).toEqual([
				{
					name: "visible",
					status: "unverified",
					creationDate: undefined,
					manuallyPinned: false,
				},
			]);
			expect(adapter.configStoreMock.findConnection).toHaveBeenCalledWith("conn");
			expect(adapter.secretStoreMock.loadSecret).toHaveBeenCalledWith(expect.objectContaining({ id: "conn" }));
			expect(awsMock.send.mock.calls[0]?.[0]?.constructor.name).toBe("ListBucketsCommand");
		});
	});

	describe("bucket discovery", () => {
		const discoveryConnection = { provider: "custom" as const, endpoint: "https://s3.example.test" };

		function respondByCommand(responses: Record<string, () => unknown>): void {
			awsMock.send.mockImplementation(async (command: { constructor: { name: string } }) => {
				const respond = responses[command.constructor.name];
				if (!respond) {
					throw new Error("unexpected command");
				}
				return respond();
			});
		}

		function sentCommandNames(): string[] {
			return awsMock.send.mock.calls.map((call) => call[0]?.constructor.name);
		}

		function providerError(name: string, message: string, status: number): Error {
			return Object.assign(new Error(message), {
				name,
				$metadata: {
					httpStatusCode: status,
					requestId: "request-1",
					attempts: 1,
				},
			});
		}

		it("lists discovered buckets and validates missing pinned buckets", async () => {
			const adapter = await createAdapter({}, { ...discoveryConnection, pinnedBuckets: ["visible", "manual"] });
			respondByCommand({
				ListBucketsCommand: () => ({
					Buckets: [{ Name: "visible", CreationDate: new Date("2026-07-01T00:00:00.000Z") }, { Name: "" }],
				}),
				HeadBucketCommand: () => ({}),
			});

			await expect(adapter.listBuckets("conn" as ConnectionId)).resolves.toEqual([
				{
					name: "visible",
					status: "unverified",
					creationDate: "2026-07-01T00:00:00.000Z",
					manuallyPinned: false,
				},
				{
					name: "manual",
					status: "verified",
					manuallyPinned: true,
				},
			]);
			expect(sentCommandNames()).toEqual(["ListBucketsCommand", "HeadBucketCommand"]);
		});

		it("falls back to pinned buckets when bucket discovery is access-denied", async () => {
			const adapter = await createAdapter({}, { ...discoveryConnection, pinnedBuckets: ["manual"] });
			respondByCommand({
				ListBucketsCommand: () => {
					throw providerError("AccessDenied", "ListBuckets denied", 403);
				},
				HeadBucketCommand: () => ({}),
			});

			await expect(adapter.listBuckets("conn" as ConnectionId)).resolves.toEqual([
				{
					name: "manual",
					status: "verified",
					manuallyPinned: true,
				},
			]);
			expect(adapter.loggerMock.addDiagnostic).toHaveBeenCalledWith(
				expect.objectContaining({
					connectionId: "conn",
					operation: "list-buckets",
					message: "Bucket discovery failed; showing manually pinned buckets.",
					httpStatus: 403,
				}),
			);
		});

		it("does not fall back to pinned buckets for signature failures", async () => {
			const adapter = await createAdapter({}, { ...discoveryConnection, pinnedBuckets: ["manual"] });
			respondByCommand({
				ListBucketsCommand: () => {
					throw providerError("SignatureDoesNotMatch", "Bad signature", 403);
				},
			});

			await expect(adapter.listBuckets("conn" as ConnectionId)).rejects.toMatchObject({
				name: "SignatureDoesNotMatch",
			});
			expect(adapter.loggerMock.addDiagnostic).not.toHaveBeenCalled();
		});

		it("validates pinned buckets through minimal listing when HeadBucket is denied", async () => {
			const adapter = await createAdapter({}, { ...discoveryConnection, pinnedBuckets: ["manual"] });
			respondByCommand({
				ListBucketsCommand: () => ({ Buckets: [] }),
				HeadBucketCommand: () => {
					throw providerError("AccessDenied", "HeadBucket denied", 403);
				},
				ListObjectsV2Command: () => ({}),
			});

			await expect(adapter.listBuckets("conn" as ConnectionId)).resolves.toEqual([
				{ name: "manual", status: "verified", manuallyPinned: true },
			]);
			expect(sentCommandNames()).toEqual(["ListBucketsCommand", "HeadBucketCommand", "ListObjectsV2Command"]);
			expect(awsMock.send.mock.calls[2]?.[0]?.input).toEqual({
				Bucket: "manual",
				Prefix: "",
				Delimiter: "/",
				MaxKeys: 1,
			});
		});

		it("marks unreachable pinned buckets unverified", async () => {
			const adapter = await createAdapter({}, { ...discoveryConnection, pinnedBuckets: ["manual"] });
			respondByCommand({
				ListBucketsCommand: () => ({ Buckets: [] }),
				HeadBucketCommand: () => {
					throw providerError("AccessDenied", "Denied", 403);
				},
				ListObjectsV2Command: () => {
					throw providerError("AccessDenied", "Denied", 403);
				},
			});

			await expect(adapter.listBuckets("conn" as ConnectionId)).resolves.toEqual([
				{ name: "manual", status: "unverified", manuallyPinned: true },
			]);
		});
	});

	describe("headBucket", () => {
		it("normalizes identity and uses remembered bucket regions", async () => {
			const adapter = await createAdapter({}, regionAwareConnection);
			awsMock.send.mockResolvedValueOnce({});

			await adapter.headBucket(" conn " as ConnectionId, " manual ");

			expect(awsMock.clientConfigs).toEqual([expect.objectContaining({ region: "eu-west-1" })]);
			expect(awsMock.sendClientConfigs).toEqual([expect.objectContaining({ region: "eu-west-1" })]);
			expect(awsMock.send.mock.calls[0]?.[0]?.constructor.name).toBe("HeadBucketCommand");
			expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual({ Bucket: "manual" });
		});
	});

	describe("deleteBucket", () => {
		it("deletes buckets through the provider with normalized identity", async () => {
			const adapter = await createAdapter({}, regionAwareConnection);
			awsMock.send.mockResolvedValueOnce({});

			await adapter.deleteBucket(" conn " as ConnectionId, " archive ");

			expect(awsMock.clientConfigs).toEqual([expect.objectContaining({ region: "eu-west-1" })]);
			expect(awsMock.send.mock.calls[0]?.[0]?.constructor.name).toBe("DeleteBucketCommand");
			expect(awsMock.send.mock.calls[0]?.[0]?.input).toEqual({ Bucket: "archive" });
			expect(adapter.loggerMock.addDiagnostic).toHaveBeenCalledWith(
				expect.objectContaining({
					connectionId: "conn",
					bucket: "archive",
					operation: "delete-bucket",
					message: "Deleted bucket archive.",
				}),
			);
		});

		it("records provider diagnostics when bucket deletion fails", async () => {
			const adapter = await createAdapter();
			awsMock.send.mockRejectedValueOnce({
				name: "AccessDenied",
				message: "denied",
				$metadata: {
					httpStatusCode: 403,
					requestId: "REQ-DELETE",
					attempts: 2,
				},
			});

			await expect(adapter.deleteBucket("conn" as ConnectionId, "archive")).rejects.toEqual(
				expect.objectContaining({
					category: "access-denied",
					httpStatus: 403,
					providerRequestId: "REQ-DELETE",
					retryCount: 1,
				}),
			);

			expect(adapter.loggerMock.addDiagnostic).toHaveBeenCalledWith(
				expect.objectContaining({
					connectionId: "conn",
					bucket: "archive",
					operation: "delete-bucket",
					endpoint: "http://127.0.0.1:9000",
					region: "us-east-1",
					httpStatus: 403,
					providerRequestId: "REQ-DELETE",
					retryCount: 1,
					raw: expect.stringContaining("AccessDenied"),
				}),
			);
		});
	});

	it.each([
		{
			label: "head bucket blank connection id",
			invoke: (adapter: Awaited<ReturnType<typeof createAdapter>>) => adapter.headBucket(" " as ConnectionId, "manual"),
			message: "Connection id must not be empty.",
		},
		{
			label: "head bucket non-string bucket",
			invoke: (adapter: Awaited<ReturnType<typeof createAdapter>>) =>
				adapter.headBucket("conn" as ConnectionId, {} as unknown as string),
			message: "Bucket must be a string.",
		},
		{
			label: "head bucket blank bucket",
			invoke: (adapter: Awaited<ReturnType<typeof createAdapter>>) => adapter.headBucket("conn" as ConnectionId, " "),
			message: "Bucket must not be empty.",
		},
		{
			label: "delete bucket blank connection id",
			invoke: (adapter: Awaited<ReturnType<typeof createAdapter>>) =>
				adapter.deleteBucket(" " as ConnectionId, "archive"),
			message: "Connection id must not be empty.",
		},
		{
			label: "delete bucket non-string bucket",
			invoke: (adapter: Awaited<ReturnType<typeof createAdapter>>) =>
				adapter.deleteBucket("conn" as ConnectionId, {} as unknown as string),
			message: "Bucket must be a string.",
		},
		{
			label: "delete bucket blank bucket",
			invoke: (adapter: Awaited<ReturnType<typeof createAdapter>>) => adapter.deleteBucket("conn" as ConnectionId, " "),
			message: "Bucket must not be empty.",
		},
	])("rejects malformed $label before provider access", async ({ invoke, message }) => {
		const adapter = await createAdapter();

		await expect(invoke(adapter)).rejects.toThrow(message);

		expect(adapter.configStoreMock.findConnection).not.toHaveBeenCalled();
		expect(adapter.secretStoreMock.loadSecret).not.toHaveBeenCalled();
		expect(awsMock.clientConfigs).toEqual([]);
		expect(awsMock.send).not.toHaveBeenCalled();
	});
});
