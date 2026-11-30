import { Readable } from "node:stream";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { lookup as lookupMime } from "mime-types";
import { DEFAULT_PREVIEW_BYTE_LIMIT, DEFAULT_PREVIEW_TIMEOUT_MS } from "../../shared/constants.js";
import type { PreviewRequest, PreviewResult } from "../../shared/types.js";
import { normalizeOptionalTrimmedString } from "../normalization.js";
import type { S3OperationOptions } from "./s3Inputs.js";
import { previewResultFromBytes, previewTooLargeResult } from "./s3PreviewContent.js";
import { headObject } from "./s3Read.js";
import { isAsyncIterable, isIterable, isWebReadableStream } from "./s3ResponseBodyGuards.js";
import type { S3Runtime } from "./s3Runtime.js";

export class PreviewByteLimitError extends Error {
	constructor() {
		super("Preview exceeded byte limit.");
	}
}

export class PreviewTimeoutError extends Error {
	constructor() {
		super("Preview timed out.");
	}
}

export async function preview(
	runtime: S3Runtime,
	request: PreviewRequest,
	options: S3OperationOptions = {},
): Promise<PreviewResult> {
	const { client } = await runtime.bundle(request.connectionId, request.bucket);
	const head = await headObject(runtime, request, false, { abortSignal: options.abortSignal });
	if ((head.size ?? 0) > DEFAULT_PREVIEW_BYTE_LIMIT) {
		return previewTooLargeResult({
			key: request.key,
			bytesFetched: 0,
			contentType: head.contentType,
		});
	}
	const response = await runtime.runSdk(request.connectionId, () =>
		client.send(
			new GetObjectCommand({
				Bucket: request.bucket,
				Key: request.key,
				Range: `bytes=0-${DEFAULT_PREVIEW_BYTE_LIMIT - 1}`,
			}),
			{ abortSignal: options.abortSignal },
		),
	);
	const contentType =
		normalizeOptionalTrimmedString(response.ContentType) ??
		head.contentType ??
		normalizeOptionalTrimmedString(lookupMime(request.key));
	let bytes: Buffer;
	try {
		bytes = await previewBodyToBuffer(response.Body, DEFAULT_PREVIEW_BYTE_LIMIT);
	} catch (error) {
		return previewReadErrorResult(error, { contentType, key: request.key });
	}
	return previewResultFromBytes({ bytes, contentType, key: request.key });
}

function previewReadErrorResult(
	error: unknown,
	input: { contentType: string | undefined; key: string },
): PreviewResult {
	if (error instanceof PreviewByteLimitError) {
		return previewTooLargeResult({
			key: input.key,
			contentType: input.contentType,
			bytesFetched: DEFAULT_PREVIEW_BYTE_LIMIT,
		});
	}
	if (error instanceof PreviewTimeoutError) {
		return {
			kind: "error",
			title: input.key,
			contentType: input.contentType,
			bytesFetched: 0,
			message: "Preview timed out. Download the object to inspect the full content.",
		};
	}
	return {
		kind: "error",
		title: input.key,
		contentType: input.contentType,
		bytesFetched: 0,
		message: "Preview could not read object bytes safely. Download the object to inspect the full content.",
	};
}

export async function previewBodyToBuffer(
	body: unknown,
	limit: number,
	timeoutMs = DEFAULT_PREVIEW_TIMEOUT_MS,
): Promise<Buffer> {
	if (!body) {
		return Buffer.alloc(0);
	}
	const inline = inlinePreviewBodyToBuffer(body);
	if (inline) {
		if (inline.byteLength > limit) {
			throw new PreviewByteLimitError();
		}
		return inline;
	}
	const blob = await blobPreviewBodyToBuffer(body, limit, timeoutMs);
	if (blob) {
		return blob;
	}
	return streamPreviewBodyToBuffer(body, limit, timeoutMs);
}

function inlinePreviewBodyToBuffer(body: unknown): Buffer | undefined {
	if (Buffer.isBuffer(body)) {
		return body;
	}
	if (body instanceof Uint8Array) {
		return Buffer.from(body);
	}
	if (body instanceof ArrayBuffer) {
		return Buffer.from(body);
	}
	if (ArrayBuffer.isView(body)) {
		return Buffer.from(body.buffer, body.byteOffset, body.byteLength);
	}
	if (typeof body === "string") {
		return Buffer.from(body);
	}
	return undefined;
}

async function blobPreviewBodyToBuffer(body: unknown, limit: number, timeoutMs: number): Promise<Buffer | undefined> {
	if (!isSizedBlobLike(body)) {
		return undefined;
	}
	if (body.size > limit) {
		throw new PreviewByteLimitError();
	}
	const buffer = Buffer.from(await previewTimeout(body.arrayBuffer(), timeoutMs));
	if (buffer.byteLength > limit) {
		throw new PreviewByteLimitError();
	}
	return buffer;
}

async function previewTimeout<T>(operation: Promise<T>, timeoutMs: number): Promise<T> {
	let rejectTimeout: (error: PreviewTimeoutError) => void = () => undefined;
	const timeoutPromise = new Promise<never>((_resolve, reject) => {
		rejectTimeout = reject;
	});
	const timeout = setTimeout(() => {
		rejectTimeout(new PreviewTimeoutError());
	}, timeoutMs);
	try {
		return await Promise.race([operation, timeoutPromise]);
	} finally {
		clearTimeout(timeout);
	}
}

function isSizedBlobLike(body: unknown): body is {
	size: number;
	arrayBuffer: () => Promise<ArrayBuffer>;
} {
	return Boolean(
		body &&
		typeof body === "object" &&
		typeof (body as { size?: unknown }).size === "number" &&
		Number.isFinite((body as { size: number }).size) &&
		(body as { size: number }).size >= 0 &&
		typeof (body as { arrayBuffer?: unknown }).arrayBuffer === "function",
	);
}

async function streamPreviewBodyToBuffer(body: unknown, limit: number, timeoutMs: number): Promise<Buffer> {
	const stream = previewBodyToReadable(body);
	let rejectTimeout: (error: PreviewTimeoutError) => void = () => undefined;
	const timeoutPromise = new Promise<never>((_resolve, reject) => {
		rejectTimeout = reject;
	});
	const timeout = setTimeout(() => {
		const error = new PreviewTimeoutError();
		stream.destroy(error);
		rejectTimeout(error);
	}, timeoutMs);
	try {
		return await Promise.race([readStreamToBuffer(stream, limit), timeoutPromise]);
	} finally {
		clearTimeout(timeout);
	}
}

function previewBodyToReadable(body: unknown): Readable {
	if (body instanceof Readable) {
		return body;
	}
	if (isWebReadableStream(body)) {
		return Readable.fromWeb(body);
	}
	if (isAsyncIterable(body)) {
		return Readable.from(body);
	}
	if (isIterable(body)) {
		return Readable.from(body);
	}
	throw new Error("Provider did not return a readable preview body.");
}

async function readStreamToBuffer(stream: Readable, limit: number): Promise<Buffer> {
	const chunks: Buffer[] = [];
	let total = 0;
	for await (const chunk of stream) {
		const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
		total += buffer.byteLength;
		if (total > limit) {
			throw new PreviewByteLimitError();
		}
		chunks.push(buffer);
	}
	return Buffer.concat(chunks);
}
