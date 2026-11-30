import { Readable } from "node:stream";
import { describe, expect, it } from "vitest";
import { SINGLE_COPY_LIMIT_BYTES } from "../../shared/constants.js";
import type { ConnectionId } from "../../shared/types.js";
import { normalizeRequiredString } from "../normalization.js";
import {
	normalizeAdapterBucketIdentity,
	normalizeAdapterConnectionId,
	normalizeAdapterCopyInput,
	normalizeAdapterCreateObjectInput,
	normalizeAdapterDeleteInput,
	normalizeAdapterDirectJumpInput,
	normalizeAdapterListPrefixInput,
	normalizeAdapterObjectIdentity,
	normalizeAdapterPresignRequest,
	normalizeAdapterPreviewRequest,
	normalizeAdapterPutObjectInput,
	normalizeAdapterRecursiveListInput,
	normalizeMultipartCopyThresholdBytes,
} from "./s3Inputs.js";

describe("s3Inputs identity and request inputs", () => {
	it("normalizes identity inputs while preserving literal object keys", () => {
		expect(normalizeAdapterConnectionId(" conn ")).toBe("conn");
		expect(
			normalizeAdapterBucketIdentity({
				connectionId: " conn ",
				bucket: " bucket ",
			}),
		).toEqual({
			connectionId: "conn",
			bucket: "bucket",
		});
		expect(
			normalizeAdapterObjectIdentity({
				connectionId: " conn ",
				bucket: " bucket ",
				key: " report.txt ",
			}),
		).toEqual({
			connectionId: "conn",
			bucket: "bucket",
			key: " report.txt ",
		});
	});

	it("rejects malformed identity inputs", () => {
		expect(() => normalizeAdapterConnectionId(" ")).toThrow("Connection id must not be empty.");
		expect(() => normalizeAdapterBucketIdentity({ connectionId: "conn", bucket: ["bucket"] })).toThrow(
			"Bucket must be a string.",
		);
		expect(() => normalizeAdapterObjectIdentity({ connectionId: "conn", bucket: "bucket", key: "" })).toThrow(
			"Object key must not be empty.",
		);
	});

	it("normalizes presign, preview, list, recursive-list, and direct-jump inputs", () => {
		expect(
			normalizeAdapterPresignRequest({
				connectionId: " conn ",
				bucket: " bucket ",
				key: " object.txt ",
				expiresInSeconds: "900",
				filename: 123,
			}),
		).toEqual({
			connectionId: "conn",
			bucket: "bucket",
			key: " object.txt ",
			expiresInSeconds: Number.NaN,
		});
		expect(
			normalizeAdapterPresignRequest({
				connectionId: "conn",
				bucket: "bucket",
				key: "object.txt",
				expiresInSeconds: 900,
				filename: "download.txt",
			}),
		).toEqual({
			connectionId: "conn",
			bucket: "bucket",
			key: "object.txt",
			expiresInSeconds: 900,
			filename: "download.txt",
		});
		expect(
			normalizeAdapterPreviewRequest({
				connectionId: " conn ",
				bucket: " bucket ",
				key: " object.txt ",
			}),
		).toEqual({
			connectionId: "conn",
			bucket: "bucket",
			key: " object.txt ",
		});
		expect(
			normalizeAdapterListPrefixInput({
				connectionId: " conn ",
				bucket: " bucket ",
				prefix: " logs/ ",
				continuationToken: " next ",
			}),
		).toEqual({
			connectionId: "conn",
			bucket: "bucket",
			prefix: " logs/ ",
			continuationToken: "next",
		});
		expect(
			normalizeAdapterRecursiveListInput({
				connectionId: " conn ",
				bucket: " bucket ",
				prefix: " logs/ ",
			}),
		).toEqual({
			connectionId: "conn",
			bucket: "bucket",
			prefix: " logs/ ",
		});
		expect(
			normalizeAdapterDirectJumpInput({
				connectionId: " conn ",
				bucket: " bucket ",
				input: " report.txt ",
			}),
		).toEqual({
			connectionId: "conn",
			bucket: "bucket",
			input: " report.txt ",
		});
	});

	it("rejects malformed request inputs before provider calls", () => {
		expect(() => normalizeAdapterPresignRequest(null)).toThrow("Presign request must be an object.");
		expect(() => normalizeAdapterPreviewRequest(undefined)).toThrow("Preview request must be an object.");
		expect(() =>
			normalizeAdapterListPrefixInput({
				connectionId: "conn",
				bucket: "bucket",
				prefix: "logs/",
				continuationToken: " ",
			}),
		).toThrow("Continuation token must be a non-empty string.");
		expect(() =>
			normalizeAdapterDirectJumpInput({
				connectionId: "conn",
				bucket: "bucket",
				input: 123,
			}),
		).toThrow("Path must be a string.");
	});

	it("normalizes remembered bucket regions and multipart copy thresholds", () => {
		expect(normalizeRequiredString(" bucket ", "Bucket")).toBe("bucket");
		expect(normalizeRequiredString(" us-east-1 ", "Region")).toBe("us-east-1");
		expect(() => normalizeRequiredString(" ", "Bucket")).toThrow("Bucket must not be empty.");
		expect(normalizeMultipartCopyThresholdBytes(undefined)).toBe(SINGLE_COPY_LIMIT_BYTES);
		expect(normalizeMultipartCopyThresholdBytes(0)).toBe(SINGLE_COPY_LIMIT_BYTES);
		expect(normalizeMultipartCopyThresholdBytes(12.8)).toBe(12);
		expect(normalizeMultipartCopyThresholdBytes(SINGLE_COPY_LIMIT_BYTES + 1)).toBe(SINGLE_COPY_LIMIT_BYTES);
	});
});

describe("s3Inputs mutation inputs", () => {
	it("normalizes copy, put, and delete inputs while preserving abort signals", () => {
		const abortSignal = new AbortController().signal;
		const body = Readable.from(["payload"]);

		expect(
			normalizeAdapterCopyInput({
				connectionId: " conn " as ConnectionId,
				sourceBucket: " source ",
				sourceKey: " source.txt ",
				destinationBucket: " destination ",
				destinationKey: " destination.txt ",
				size: 12,
				abortSignal,
			}),
		).toEqual({
			connectionId: "conn",
			sourceBucket: "source",
			sourceKey: " source.txt ",
			destinationBucket: "destination",
			destinationKey: " destination.txt ",
			size: 12,
			abortSignal,
		});

		expect(
			normalizeAdapterPutObjectInput({
				connectionId: " conn " as ConnectionId,
				bucket: " bucket ",
				key: " upload.txt ",
				body,
				size: 7,
				abortSignal,
			}),
		).toEqual({
			connectionId: "conn",
			bucket: "bucket",
			key: " upload.txt ",
			body,
			size: 7,
			abortSignal,
		});

		expect(
			normalizeAdapterCreateObjectInput({
				connectionId: " conn " as ConnectionId,
				bucket: " bucket ",
				prefix: "projects/",
				name: "notes",
				kind: "folder",
				conflictPolicy: "cancel",
			}),
		).toEqual({
			connectionId: "conn",
			bucket: "bucket",
			prefix: "projects/",
			name: "notes",
			kind: "folder",
			conflictPolicy: "cancel",
		});

		expect(
			normalizeAdapterDeleteInput({
				connectionId: " conn " as ConnectionId,
				bucket: " bucket ",
				keys: [" a.txt ", "b.txt"],
			}),
		).toEqual({
			connectionId: "conn",
			bucket: "bucket",
			keys: [" a.txt ", "b.txt"],
		});
	});

	it("rejects malformed copy, put, and delete inputs", () => {
		expect(() =>
			normalizeAdapterCopyInput({
				connectionId: "conn" as ConnectionId,
				sourceBucket: "bucket",
				sourceKey: "",
				destinationBucket: "bucket",
				destinationKey: "copy.txt",
			}),
		).toThrow("Object key must not be empty.");
		expect(() =>
			normalizeAdapterPutObjectInput({
				connectionId: "conn" as ConnectionId,
				bucket: "bucket",
				key: "upload.txt",
				body: ["not-readable"] as unknown as Readable,
			}),
		).toThrow("Upload body must be a readable stream.");
		expect(() =>
			normalizeAdapterPutObjectInput({
				connectionId: "conn" as ConnectionId,
				bucket: "bucket",
				key: "upload.txt",
				body: Readable.from(["payload"]),
				size: -1,
			}),
		).toThrow("Upload size must be a non-negative number.");
		expect(() =>
			normalizeAdapterCreateObjectInput({
				connectionId: "conn" as ConnectionId,
				bucket: "bucket",
				prefix: "",
				name: "nested/name",
				kind: "folder",
				conflictPolicy: "cancel",
			}),
		).toThrow("Names cannot contain a slash.");
		expect(() =>
			normalizeAdapterDeleteInput({
				connectionId: "conn" as ConnectionId,
				bucket: "bucket",
				keys: [],
			}),
		).toThrow("Delete keys must not be empty.");
		expect(() =>
			normalizeAdapterDeleteInput({
				connectionId: "conn" as ConnectionId,
				bucket: "bucket",
				keys: ["ok", ""],
			}),
		).toThrow("Object key must not be empty.");
	});
});
