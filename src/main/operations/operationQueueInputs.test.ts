import { describe, expect, it } from "vitest";
import type { ConnectionId } from "../../shared/types.js";
import {
	normalizeDeleteInput,
	normalizeDownloadInput,
	normalizeMetadataRewriteInput,
	normalizeRenamePlan,
	normalizeTagEditInput,
	normalizeUploadInput,
} from "./operationQueueInputs.js";

const connectionId = "conn" as ConnectionId;

const validDelete = {
	connectionId,
	bucket: "bucket",
	keys: ["root.txt"],
	prefixes: [],
};

const validTagEdit = {
	connectionId,
	bucket: "bucket",
	key: "manifest.json",
	tags: { env: "prod" },
};

const validMetadataRewrite = {
	connectionId,
	bucket: "bucket",
	key: "manifest.json",
	userMetadata: {},
};

const validDownload = {
	connectionId,
	bucket: "bucket",
	keys: ["file.txt"],
	prefixes: [],
	destination: "/tmp/download-root",
	conflictPolicy: "overwrite",
};

const validUpload = {
	connectionId,
	bucket: "bucket",
	prefix: "",
	paths: ["/tmp/file.txt"],
	conflictPolicy: "overwrite",
};

describe("operation queue mutation input normalization", () => {
	it("normalizes delete requests", () => {
		expect(
			normalizeDeleteInput({
				connectionId: " conn ",
				bucket: " bucket ",
				keys: [" root.txt "],
				prefixes: [" prefix/ "],
			}),
		).toEqual({
			connectionId,
			bucket: "bucket",
			keys: [" root.txt "],
			prefixes: [" prefix/ "],
		});
	});

	it.each([
		{ input: undefined, message: "Delete input must be an object" },
		{ input: { ...validDelete, bucket: 123 }, message: "Bucket must be a string" },
		{ input: { ...validDelete, keys: "root.txt" }, message: "Delete keys must be an array" },
		{ input: { ...validDelete, keys: [123] }, message: "Delete keys must contain only strings" },
		{
			input: { ...validDelete, keys: [""] },
			message: "Delete keys must not contain empty object keys",
		},
		{
			input: { ...validDelete, keys: [], prefixes: "prefix/" },
			message: "Delete prefixes must be an array",
		},
		{
			input: { ...validDelete, keys: [], prefixes: [123] },
			message: "Delete prefixes must contain only strings",
		},
		{
			input: { ...validDelete, keys: [], prefixes: [""] },
			message: "Delete prefixes must not contain empty prefixes",
		},
		{
			input: { ...validDelete, connectionId: " ", keys: [], prefixes: [] },
			message: "Connection id must not be empty",
		},
		{
			input: { ...validDelete, keys: [], prefixes: [] },
			message: "Delete request must include at least one key or prefix",
		},
	])("rejects malformed delete requests: $message", ({ input, message }) => {
		expect(() => normalizeDeleteInput(input)).toThrow(message);
	});

	it("normalizes tag and metadata rewrite requests", () => {
		expect(
			normalizeTagEditInput({
				connectionId: " conn ",
				bucket: " bucket ",
				key: " manifest.json ",
				tags: { env: "prod" },
			}),
		).toEqual({
			connectionId,
			bucket: "bucket",
			key: " manifest.json ",
			tags: { env: "prod" },
		});
		expect(
			normalizeMetadataRewriteInput({
				connectionId: " conn ",
				bucket: " bucket ",
				key: " manifest.json ",
				storageClass: " STANDARD ",
				contentType: " application/json ",
				contentDisposition: 42,
				contentEncoding: " ",
				cacheControl: " max-age=3600 ",
				userMetadata: { " x-amz-meta-owner ": "ops" },
			}),
		).toEqual({
			connectionId,
			bucket: "bucket",
			key: " manifest.json ",
			storageClass: "STANDARD",
			contentType: "application/json",
			contentDisposition: undefined,
			contentEncoding: undefined,
			cacheControl: "max-age=3600",
			userMetadata: { owner: "ops" },
		});
	});

	it.each([
		{ input: undefined, message: "Tag edit input must be an object" },
		{ input: { ...validTagEdit, bucket: 123 }, message: "Bucket must be a string" },
		{ input: { ...validTagEdit, key: 123 }, message: "Object key must be a string" },
		{ input: { ...validTagEdit, key: "" }, message: "Object key must not be empty" },
		{ input: { ...validTagEdit, tags: [] }, message: "Tags must be an object" },
		{ input: { ...validTagEdit, tags: { env: 123 } }, message: "Tags values must be strings" },
	])("rejects malformed tag edit requests: $message", ({ input, message }) => {
		expect(() => normalizeTagEditInput(input)).toThrow(message);
	});

	it("keeps tag keys exactly as provided", () => {
		expect(normalizeTagEditInput({ ...validTagEdit, tags: { " ": "prod" } }).tags).toEqual({
			" ": "prod",
		});
		expect(normalizeTagEditInput({ ...validTagEdit, tags: { Env: "stage", env: "prod" } }).tags).toEqual({
			Env: "stage",
			env: "prod",
		});
		expect(
			normalizeTagEditInput({
				...validTagEdit,
				tags: Object.fromEntries(Array.from({ length: 11 }, (_item, index) => [`tag${index}`, "value"])),
			}).tags,
		).toHaveProperty("tag10", "value");
	});

	it.each([
		{ input: undefined, message: "Metadata rewrite input must be an object" },
		{ input: { ...validMetadataRewrite, bucket: 123 }, message: "Bucket must be a string" },
		{ input: { ...validMetadataRewrite, key: 123 }, message: "Object key must be a string" },
		{ input: { ...validMetadataRewrite, key: "" }, message: "Object key must not be empty" },
		{
			input: { ...validMetadataRewrite, userMetadata: [] },
			message: "User metadata must be an object",
		},
		{
			input: { ...validMetadataRewrite, userMetadata: { " ": "ops" } },
			message: "User metadata keys must not be empty",
		},
		{
			input: {
				...validMetadataRewrite,
				userMetadata: { "x-amz-meta-owner": "ops", Owner: "platform" },
			},
			message: "User metadata keys are case-insensitive and must be unique",
		},
		{
			input: { ...validMetadataRewrite, userMetadata: { owner: 123 } },
			message: "User metadata values must be strings",
		},
	])("rejects malformed metadata rewrite requests: $message", ({ input, message }) => {
		expect(() => normalizeMetadataRewriteInput(input)).toThrow(message);
	});
});

describe("operation queue transfer input normalization", () => {
	it("normalizes download requests", () => {
		expect(
			normalizeDownloadInput({
				connectionId: " conn ",
				bucket: " bucket ",
				keys: [" root.txt "],
				prefixes: [" prefix/ "],
				destination: " /tmp/download-root ",
				destinationKind: "directory",
				conflictPolicy: "overwrite",
			}),
		).toEqual({
			connectionId,
			bucket: "bucket",
			keys: [" root.txt "],
			prefixes: [" prefix/ "],
			destination: " /tmp/download-root ",
			destinationKind: "directory",
			conflictPolicy: "overwrite",
		});
	});

	it("normalizes explicit download path layouts", () => {
		expect(normalizeDownloadInput({ ...validDownload, pathLayout: "bucket" })).toEqual(
			expect.objectContaining({ pathLayout: "bucket" }),
		);
		expect(normalizeDownloadInput({ ...validDownload, pathLayout: "selection" })).toEqual(
			expect.objectContaining({ pathLayout: "selection" }),
		);
		expect(normalizeDownloadInput(validDownload)).not.toHaveProperty("pathLayout");
	});

	it.each([
		{ input: undefined, message: "Download input must be an object" },
		{ input: { ...validDownload, connectionId: 123 }, message: "Connection id must be a string" },
		{ input: { ...validDownload, bucket: 123 }, message: "Bucket must be a string" },
		{ input: { ...validDownload, keys: "file.txt" }, message: "Download keys must be an array" },
		{
			input: { ...validDownload, keys: [123] },
			message: "Download keys must contain only strings",
		},
		{
			input: { ...validDownload, keys: [""] },
			message: "Download keys must not contain empty object keys",
		},
		{
			input: { ...validDownload, keys: [], prefixes: "prefix/" },
			message: "Download prefixes must be an array",
		},
		{
			input: { ...validDownload, keys: [], prefixes: [123] },
			message: "Download prefixes must contain only strings",
		},
		{
			input: { ...validDownload, keys: [], prefixes: [""] },
			message: "Download prefixes must not contain empty prefixes",
		},
		{
			input: { ...validDownload, destination: 123 },
			message: "Download destination must be a string",
		},
		{
			input: { ...validDownload, destinationKind: "archive" },
			message: "Download destination kind is invalid",
		},
		{
			input: { ...validDownload, pathLayout: "flat" },
			message: "Download path layout is invalid",
		},
		{
			input: { ...validDownload, conflictPolicy: "replace" },
			message: "Download conflict policy is invalid",
		},
		{
			input: { ...validDownload, keys: [], prefixes: [] },
			message: "Download request must include at least one key or prefix",
		},
	])("rejects malformed download requests: $message", ({ input, message }) => {
		expect(() => normalizeDownloadInput(input)).toThrow(message);
	});

	it("normalizes upload requests", () => {
		expect(
			normalizeUploadInput({
				connectionId: " conn ",
				bucket: " bucket ",
				prefix: "/docs",
				paths: ["/tmp/file.txt"],
				conflictPolicy: "skip",
			}),
		).toEqual({
			connectionId,
			bucket: "bucket",
			prefix: "docs",
			paths: ["/tmp/file.txt"],
			conflictPolicy: "skip",
		});
	});

	it.each([
		{ input: undefined, message: "Upload input must be an object" },
		{ input: { ...validUpload, connectionId: 123 }, message: "Connection id must be a string" },
		{ input: { ...validUpload, prefix: 123 }, message: "Upload prefix must be a string" },
		{ input: { ...validUpload, paths: "/tmp/file.txt" }, message: "Upload paths must be an array" },
		{ input: { ...validUpload, paths: [123] }, message: "Upload paths must contain only strings" },
		{
			input: { ...validUpload, paths: [""] },
			message: "Upload paths must not contain empty paths",
		},
		{
			input: { ...validUpload, paths: [] },
			message: "Upload request must include at least one local path",
		},
		{
			input: { ...validUpload, conflictPolicy: "rename" },
			message: "Remote conflict policy is invalid",
		},
	])("rejects malformed upload requests: $message", ({ input, message }) => {
		expect(() => normalizeUploadInput(input)).toThrow(message);
	});
});

describe("operation queue rename input normalization", () => {
	it("normalizes rename plans", () => {
		expect(
			normalizeRenamePlan({
				sourceBucket: " source ",
				destinationBucket: " dest ",
				remoteConflictPolicy: "overwrite",
				items: [
					{
						sourceKey: " old/a.txt ",
						destinationKey: " new/a.txt ",
						size: 5,
						deleteOriginalAfterCopy: true,
					},
				],
				prefixItems: [{ sourcePrefix: " old/ ", destinationPrefix: " new/ " }],
				sourcePrefix: " old/ ",
				destinationPrefix: " new/ ",
				requiresMultipartCopy: false,
				warning: " copy then delete ",
			}),
		).toEqual({
			operation: "move",
			sourceBucket: "source",
			destinationBucket: "dest",
			remoteConflictPolicy: "overwrite",
			items: [
				{
					sourceKey: " old/a.txt ",
					destinationKey: " new/a.txt ",
					size: 5,
					deleteOriginalAfterCopy: true,
				},
			],
			prefixItems: [{ sourcePrefix: " old/ ", destinationPrefix: " new/ " }],
			sourcePrefix: " old/ ",
			destinationPrefix: " new/ ",
			requiresMultipartCopy: false,
			warning: "copy then delete",
		});
	});

	it("rejects malformed rename plans", () => {
		const validPlan = {
			sourceBucket: "source",
			destinationBucket: "dest",
			remoteConflictPolicy: "overwrite",
			items: [
				{
					sourceKey: "old/a.txt",
					destinationKey: "new/a.txt",
					size: 5,
					deleteOriginalAfterCopy: true,
				},
			],
			prefixItems: [{ sourcePrefix: "old/", destinationPrefix: "new/" }],
			requiresMultipartCopy: false,
			warning: "copy then delete",
		};

		expect(() => normalizeRenamePlan(undefined)).toThrow("Rename plan must be an object");
		expect(() => normalizeRenamePlan({ ...validPlan, remoteConflictPolicy: "rename" })).toThrow(
			"Remote conflict policy is invalid",
		);
		expect(() => normalizeRenamePlan({ ...validPlan, operation: "sync" })).toThrow("Remote copy operation is invalid");
		expect(() => normalizeRenamePlan({ ...validPlan, sourceBucket: 123 })).toThrow("Source bucket must be a string");
		expect(() => normalizeRenamePlan({ ...validPlan, destinationBucket: 123 })).toThrow(
			"Destination bucket must be a string",
		);
		expect(() => normalizeRenamePlan({ ...validPlan, items: {} })).toThrow("Rename items must be an array");
		expect(() => normalizeRenamePlan({ ...validPlan, items: ["old/a.txt"] })).toThrow(
			"Rename items must contain only objects",
		);
		expect(() =>
			normalizeRenamePlan({
				...validPlan,
				items: [{ ...validPlan.items[0], sourceKey: 123 }],
			}),
		).toThrow("Object key must be a string");
		expect(() =>
			normalizeRenamePlan({
				...validPlan,
				items: [{ ...validPlan.items[0], sourceKey: "" }],
			}),
		).toThrow("Object key must not be empty");
		expect(() =>
			normalizeRenamePlan({
				...validPlan,
				items: [{ ...validPlan.items[0], destinationKey: 123 }],
			}),
		).toThrow("Destination object key must be a string");
		expect(() =>
			normalizeRenamePlan({
				...validPlan,
				items: [{ ...validPlan.items[0], destinationKey: "" }],
			}),
		).toThrow("Destination object key must not be empty");
		expect(() =>
			normalizeRenamePlan({
				...validPlan,
				items: [{ sourceKey: "old/a.txt", destinationKey: "new/a.txt", size: 5 }],
			}),
		).toThrow("Rename items must declare whether to delete the original after copy");
		expect(() =>
			normalizeRenamePlan({
				...validPlan,
				items: [{ ...validPlan.items[0], size: -1 }],
			}),
		).toThrow("Object size must be a non-negative number");
		expect(() =>
			normalizeRenamePlan({
				...validPlan,
				items: [{ ...validPlan.items[0], deleteOriginalAfterCopy: false }],
			}),
		).toThrow("Rename item delete behavior must match the remote copy operation");
		expect(() => normalizeRenamePlan({ ...validPlan, prefixItems: {} })).toThrow(
			"Rename prefix items must be an array",
		);
		expect(() => normalizeRenamePlan({ ...validPlan, prefixItems: ["old/"] })).toThrow(
			"Rename prefix items must contain only objects",
		);
		expect(() =>
			normalizeRenamePlan({
				...validPlan,
				prefixItems: [{ sourcePrefix: 123, destinationPrefix: "new/" }],
			}),
		).toThrow("Source prefix must be a string");
		expect(() =>
			normalizeRenamePlan({
				...validPlan,
				prefixItems: [{ sourcePrefix: "", destinationPrefix: "" }],
			}),
		).toThrow("Source prefix must not be empty");
		expect(() =>
			normalizeRenamePlan({
				...validPlan,
				prefixItems: [{ sourcePrefix: "old/", destinationPrefix: 123 }],
			}),
		).toThrow("Destination prefix must be a string");
		expect(() => normalizeRenamePlan({ ...validPlan, requiresMultipartCopy: "false" })).toThrow(
			"Requires multipart copy must be a boolean",
		);
		expect(() => normalizeRenamePlan({ ...validPlan, warning: 123 })).toThrow("Rename warning must be a string");
		expect(() => normalizeRenamePlan({ ...validPlan, sourcePrefix: 123 })).toThrow("Source prefix must be a string");
		expect(() => normalizeRenamePlan({ ...validPlan, sourcePrefix: " " })).toThrow("Source prefix must not be empty");
		expect(() => normalizeRenamePlan({ ...validPlan, destinationPrefix: 123 })).toThrow(
			"Destination prefix must be a string",
		);
		expect(() => normalizeRenamePlan({ ...validPlan, destinationPrefix: " " })).toThrow(
			"Destination prefix must not be empty",
		);
		expect(() => normalizeRenamePlan({ ...validPlan, items: [], prefixItems: [] })).toThrow(
			"Rename plan must include at least one object or prefix",
		);
		expect(() =>
			normalizeRenamePlan({
				sourceBucket: validPlan.sourceBucket,
				destinationBucket: validPlan.destinationBucket,
				remoteConflictPolicy: validPlan.remoteConflictPolicy,
				items: [],
				requiresMultipartCopy: validPlan.requiresMultipartCopy,
				warning: validPlan.warning,
			}),
		).toThrow("Rename plan must include at least one object or prefix");
	});

	it.each(["move", "copy"] as const)("rejects same-bucket identical object destinations for %s", (operation) => {
		expect(() =>
			normalizeRenamePlan({
				operation,
				sourceBucket: "source",
				destinationBucket: "source",
				remoteConflictPolicy: "overwrite",
				items: [
					{
						sourceKey: "manifest.json",
						destinationKey: "manifest.json",
						deleteOriginalAfterCopy: operation === "move",
					},
				],
				requiresMultipartCopy: false,
				warning: "review",
			}),
		).toThrow(`${operation === "copy" ? "Copy" : "Move"} destination must differ`);
	});

	it.each([
		{ destinationPrefix: "configs/", label: "itself" },
		{ destinationPrefix: "configs/archive/", label: "a descendant" },
	])("rejects recursive same-bucket destinations into $label", ({ destinationPrefix }) => {
		expect(() =>
			normalizeRenamePlan({
				operation: "copy",
				sourceBucket: "source",
				destinationBucket: "source",
				remoteConflictPolicy: "cancel",
				items: [],
				prefixItems: [{ sourcePrefix: "configs/", destinationPrefix }],
				requiresMultipartCopy: false,
				warning: "review",
			}),
		).toThrow("Copy destination must be outside every selected source prefix");
	});

	it("rejects a recursive destination beneath any selected source prefix", () => {
		expect(() =>
			normalizeRenamePlan({
				operation: "move",
				sourceBucket: "source",
				destinationBucket: "source",
				remoteConflictPolicy: "cancel",
				items: [],
				prefixItems: [
					{ sourcePrefix: "configs/", destinationPrefix: "archive/" },
					{ sourcePrefix: "database/", destinationPrefix: "database/archive/" },
				],
				requiresMultipartCopy: false,
				warning: "review",
			}),
		).toThrow("Move destination must be outside every selected source prefix");
	});

	it.each([
		{
			caseName: "an identical-looking prefix in another bucket",
			destinationBucket: "archive",
			destinationPrefix: "configs/",
		},
		{
			caseName: "a destination outside the source subtree",
			destinationBucket: "source",
			destinationPrefix: "archive/configs/",
		},
	])("accepts $caseName", ({ destinationBucket, destinationPrefix }) => {
		expect(
			normalizeRenamePlan({
				operation: "move",
				sourceBucket: "source",
				destinationBucket,
				remoteConflictPolicy: "cancel",
				items: [],
				prefixItems: [{ sourcePrefix: "configs/", destinationPrefix }],
				requiresMultipartCopy: false,
				warning: "review",
			}),
		).toMatchObject({ destinationBucket, prefixItems: [{ destinationPrefix }] });
	});
});
