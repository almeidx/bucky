import {
	AbortMultipartUploadCommand,
	CompleteMultipartUploadCommand,
	CreateMultipartUploadCommand,
	DeleteObjectCommand,
	GetObjectCommand,
	GetObjectTaggingCommand,
	HeadObjectCommand,
	type HeadObjectCommandOutput,
	PutObjectCommand,
	type PutObjectCommandInput,
	type S3Client,
	StorageClass as S3StorageClassValues,
	type StorageClass as S3StorageClass,
	UploadPartCopyCommand,
} from "@aws-sdk/client-s3";
import { SINGLE_COPY_LIMIT_BYTES } from "../../shared/constants.js";
import type { DeleteObjectOutcome } from "../../shared/types.js";
import { normalizeError } from "../errors/errors.js";
import { normalizeOptionalTrimmedString } from "../normalization.js";
import {
	copyObjectTaggingDirective,
	type ProviderCapabilities,
	providerCapabilitiesForClient,
} from "./s3CopyCapabilities.js";
import {
	isUnsupportedProviderOperationError,
	isUnsupportedServerSideCopyError,
	sendCopyObjectWithTaggingFallback,
} from "./s3CopyFallback.js";
import type { AdapterCopyInput, AdapterObjectIdentity, S3OperationOptions } from "./s3Inputs.js";
import {
	type NormalizedProviderTag,
	providerNonNegativeNumber,
	providerString,
	providerStringRecord,
	providerTagSet,
} from "./s3ProviderValues.js";
import type { S3Runtime } from "./s3Runtime.js";

export interface CopiedSourceIdentity {
	etag: string;
	size: number;
	versionId?: string;
}

export interface CopyObjectResult {
	sourceIdentity?: CopiedSourceIdentity;
}

interface CopyObjectClients {
	sourceClient: S3Client;
	destinationClient: S3Client;
}

interface CopyObjectIdentity {
	sourceBucket: string;
	sourceKey: string;
	destinationBucket: string;
	destinationKey: string;
}

interface CopySdkOptions extends S3OperationOptions {
	runSdk: <T>(fn: () => Promise<T>) => Promise<T>;
}

interface ClientSideCopyOptions extends CopySdkOptions {
	preserveSourceHeaders?: boolean;
	contentType?: string;
	contentDisposition?: string;
	contentEncoding?: string;
	cacheControl?: string;
	metadata?: Record<string, string>;
	storageClass?: S3StorageClass;
}

interface MultipartCopyOptions extends CopySdkOptions {
	capabilities: ProviderCapabilities;
}

interface MultipartCopySourceMetadata {
	head: HeadObjectCommandOutput;
	identity: CopiedSourceIdentity;
	tags: NormalizedProviderTag[];
}

export async function copyObject(
	runtime: S3Runtime,
	input: AdapterCopyInput,
	multipartCopyThresholdBytes: number,
): Promise<CopyObjectResult> {
	const { client: destinationClient, connection } = await runtime.bundle(input.connectionId, input.destinationBucket);
	const capabilities = await providerCapabilitiesForClient(connection, destinationClient);
	const runSdk = <T>(fn: () => Promise<T>) => runtime.runSdk(input.connectionId, fn);
	const options = { abortSignal: input.abortSignal, capabilities, runSdk };
	const getClients = async (): Promise<CopyObjectClients> => {
		const { client: sourceClient } =
			input.sourceBucket === input.destinationBucket
				? { client: destinationClient }
				: await runtime.bundle(input.connectionId, input.sourceBucket);
		return { sourceClient, destinationClient };
	};
	if (!capabilities.serverSideCopy || !capabilities.singleCopyObject) {
		return clientSideCopyObject(await getClients(), input, options);
	}
	const needsSourceMetadata = input.captureSourceIdentity || (input.size ?? 0) > multipartCopyThresholdBytes;
	const source = needsSourceMetadata
		? await loadMultipartCopySourceMetadata(await getClients(), input, options)
		: undefined;
	// A listing is only a hint. The HEAD length controls both the copy strategy and
	// all multipart ranges, including objects that shrank below the threshold.
	if (source && source.identity.size > multipartCopyThresholdBytes) {
		const clients = await getClients();
		if (!capabilities.conditionalMultipartCopy) {
			return clientSideCopyObject(clients, input, options);
		}
		try {
			await multipartCopyObject(clients, input, source, options);
			return { sourceIdentity: source.identity };
		} catch (error) {
			if (!isUnsupportedServerSideCopyError(error) && !isUnsupportedProviderOperationError(error)) {
				throw error;
			}
			// The fallback reads one complete response and returns that response's
			// identity, never the identity of the abandoned multipart source.
			return clientSideCopyObject(clients, input, options);
		}
	}
	let result: CopyObjectResult = { sourceIdentity: source?.identity };
	await sendCopyObjectWithTaggingFallback({
		client: destinationClient,
		input: {
			Bucket: input.destinationBucket,
			Key: input.destinationKey,
			CopySource: encodeCopySource(input.sourceBucket, input.sourceKey, source?.identity.versionId),
			...(source ? { CopySourceIfMatch: source.identity.etag } : {}),
			MetadataDirective: "COPY",
			...copyObjectTaggingDirective(capabilities),
		},
		abortSignal: input.abortSignal,
		runSdk,
		onUnsupportedTaggingDirective: capabilities.copyObjectTaggingFallback
			? async () => {
					result = await clientSideCopyObject(await getClients(), input, options);
				}
			: undefined,
	});
	return result;
}

// Move cleanup is separate from explicit user deletion. Never retry this request
// without its condition or delete a specific version (which would expose history).
export async function deleteCopiedSource(
	runtime: S3Runtime,
	object: AdapterObjectIdentity,
	sourceIdentity: CopiedSourceIdentity,
	options: S3OperationOptions = {},
): Promise<DeleteObjectOutcome> {
	try {
		const identity =
			sourceIdentity &&
			copiedSourceIdentity({
				ETag: sourceIdentity.etag,
				ContentLength: sourceIdentity.size,
				VersionId: sourceIdentity.versionId,
			});
		if (!identity) {
			throw new Error("The copy did not identify its source; original was retained.");
		}
		// IfMatch only compares ETags: identical-content overwrites and metadata-only
		// changes can still match. It cannot pin a revision, so retain versioned sources
		// rather than risk hiding a newer revision with a current-key delete. Even a null
		// version may belong to a suspended versioned bucket, so retain those sources too.
		if (sourceIdentity.versionId !== undefined) {
			throw new Error("Safe removal of a versioned source is unavailable; original was retained.");
		}
		const { client, connection } = await runtime.bundle(object.connectionId, object.bucket);
		if (!(await providerCapabilitiesForClient(connection, client)).conditionalSourceDelete) {
			throw new Error("This provider does not have verified conditional delete support; original was retained.");
		}
		await runtime.runSdk(object.connectionId, () =>
			client.send(
				new DeleteObjectCommand({
					Bucket: object.bucket,
					Key: object.key,
					IfMatch: identity.etag,
				}),
				{ abortSignal: options.abortSignal },
			),
		);
		return { key: object.key, status: "succeeded", message: "Deleted the copied source." };
	} catch (cause) {
		const error = normalizeError(cause, "delete copied source");
		return {
			key: object.key,
			status: "failed",
			message:
				error.category === "precondition-failed"
					? `The source changed after copy; original was retained: ${error.message}`
					: `Original deletion could not be confirmed: ${error.message}`,
			error,
		};
	}
}

export async function clientSideCopyObject(
	clients: CopyObjectClients,
	input: CopyObjectIdentity,
	options: ClientSideCopyOptions,
): Promise<CopyObjectResult> {
	const source = await options.runSdk(() =>
		clients.sourceClient.send(new GetObjectCommand({ Bucket: input.sourceBucket, Key: input.sourceKey }), {
			abortSignal: options.abortSignal,
		}),
	);
	if (!source.Body) {
		throw new Error("Provider did not return an object body for client-side copy.");
	}
	const preserveSourceHeaders = options.preserveSourceHeaders !== false;
	const putInput: PutObjectCommandInput = {
		Bucket: input.destinationBucket,
		Key: input.destinationKey,
		Body: source.Body,
		ContentLength: providerNonNegativeNumber(source.ContentLength),
		ContentType: preserveSourceHeaders
			? (options.contentType ?? normalizeOptionalTrimmedString(source.ContentType))
			: options.contentType,
		ContentDisposition: preserveSourceHeaders
			? (options.contentDisposition ?? normalizeOptionalTrimmedString(source.ContentDisposition))
			: options.contentDisposition,
		ContentEncoding: preserveSourceHeaders
			? (options.contentEncoding ?? normalizeOptionalTrimmedString(source.ContentEncoding))
			: options.contentEncoding,
		CacheControl: preserveSourceHeaders
			? (options.cacheControl ?? normalizeOptionalTrimmedString(source.CacheControl))
			: options.cacheControl,
		Metadata: options.metadata ?? (preserveSourceHeaders ? providerStringRecord(source.Metadata) : {}),
		StorageClass: preserveSourceHeaders
			? (options.storageClass ?? sdkStorageClass(normalizeOptionalTrimmedString(source.StorageClass)))
			: options.storageClass,
	};
	await options.runSdk(() =>
		clients.destinationClient.send(new PutObjectCommand(putInput), {
			abortSignal: options.abortSignal,
		}),
	);
	return { sourceIdentity: copiedSourceIdentity(source) };
}

export function sdkStorageClass(value: string | undefined): S3StorageClass | undefined {
	if (!value) {
		return undefined;
	}
	const normalized = value
		.trim()
		.replace(/[\s-]+/gu, "_")
		.toUpperCase();
	return Object.values(S3StorageClassValues).find(
		(storageClass): storageClass is S3StorageClass => storageClass === normalized,
	);
}

export function encodeCopySource(bucket: string, key: string, versionId?: string): string {
	const source = `${bucket}/${key.split("/").map(encodeURIComponent).join("/")}`;
	return versionId ? `${source}?versionId=${encodeURIComponent(versionId)}` : source;
}

function encodeTagging(tags: readonly { Key: string; Value: string }[]): string | undefined {
	const params = new URLSearchParams();
	for (const tag of tags) {
		params.set(tag.Key, tag.Value);
	}
	const encoded = params.toString();
	return encoded || undefined;
}

function copiedSourceIdentity(source: {
	ETag?: unknown;
	ContentLength?: unknown;
	VersionId?: unknown;
}): CopiedSourceIdentity | undefined {
	const etag = normalizeOptionalTrimmedString(source.ETag);
	const size = source.ContentLength;
	if (
		!etag ||
		etag === "*" ||
		/[\r\n,]/u.test(etag) ||
		typeof size !== "number" ||
		!Number.isSafeInteger(size) ||
		size < 0
	) {
		return undefined;
	}
	const versionId = providerString(source.VersionId);
	if (source.VersionId !== undefined && !versionId?.trim()) {
		return undefined;
	}
	return { etag, size, ...(versionId ? { versionId } : {}) };
}

async function loadMultipartCopySourceMetadata(
	clients: CopyObjectClients,
	input: CopyObjectIdentity,
	options: MultipartCopyOptions,
): Promise<MultipartCopySourceMetadata> {
	const head = await options.runSdk(() =>
		clients.sourceClient.send(new HeadObjectCommand({ Bucket: input.sourceBucket, Key: input.sourceKey }), {
			abortSignal: options.abortSignal,
		}),
	);
	const identity = copiedSourceIdentity(head);
	if (!identity) {
		throw new Error("Provider did not return a valid source size and ETag; original was retained.");
	}
	const tags = options.capabilities.objectTagging
		? await options
				.runSdk(() =>
					clients.sourceClient.send(
						new GetObjectTaggingCommand({
							Bucket: input.sourceBucket,
							Key: input.sourceKey,
							...(identity.versionId ? { VersionId: identity.versionId } : {}),
						}),
						{ abortSignal: options.abortSignal },
					),
				)
				.then((response) => providerTagSet(response.TagSet))
				.catch(() => [])
		: [];
	return { head, identity, tags };
}

async function multipartCopyObject(
	clients: CopyObjectClients,
	input: CopyObjectIdentity,
	source: MultipartCopySourceMetadata,
	options: MultipartCopyOptions,
): Promise<void> {
	const runSdk = options.runSdk;
	const shouldPreserveTags = options.capabilities.objectTagging;
	const { head, tags, identity } = source;
	const created = await runSdk(() =>
		clients.destinationClient.send(
			new CreateMultipartUploadCommand({
				Bucket: input.destinationBucket,
				Key: input.destinationKey,
				ContentType: normalizeOptionalTrimmedString(head.ContentType),
				ContentDisposition: normalizeOptionalTrimmedString(head.ContentDisposition),
				ContentEncoding: normalizeOptionalTrimmedString(head.ContentEncoding),
				CacheControl: normalizeOptionalTrimmedString(head.CacheControl),
				Metadata: providerStringRecord(head.Metadata),
				...(shouldPreserveTags ? { Tagging: encodeTagging(tags) } : {}),
			}),
			{ abortSignal: options.abortSignal },
		),
	);
	const uploadId = providerString(created.UploadId);
	if (!uploadId) {
		throw new Error("Provider did not return a multipart upload id.");
	}
	try {
		await copyMultipartUploadParts(clients, input, uploadId, identity, options);
	} catch (error) {
		await runSdk(() =>
			clients.destinationClient.send(
				new AbortMultipartUploadCommand({
					Bucket: input.destinationBucket,
					Key: input.destinationKey,
					UploadId: uploadId,
				}),
			),
		).catch(() => undefined);
		throw error;
	}
}

async function copyMultipartUploadParts(
	clients: CopyObjectClients,
	input: CopyObjectIdentity,
	uploadId: string,
	identity: CopiedSourceIdentity,
	options: MultipartCopyOptions,
): Promise<void> {
	const runSdk = options.runSdk;
	const { size, etag: sourceEtag, versionId } = identity;
	const source = encodeCopySource(input.sourceBucket, input.sourceKey, versionId);
	const partSize = Math.max(SINGLE_COPY_LIMIT_BYTES, Math.ceil(size / 10_000));
	const parts: Array<{ ETag: string; PartNumber: number }> = [];
	for (let start = 0, partNumber = 1; start < size; start += partSize, partNumber += 1) {
		const end = Math.min(size - 1, start + partSize - 1);
		const copied = await runSdk(() =>
			clients.destinationClient.send(
				new UploadPartCopyCommand({
					Bucket: input.destinationBucket,
					Key: input.destinationKey,
					UploadId: uploadId,
					PartNumber: partNumber,
					CopySource: source,
					CopySourceIfMatch: sourceEtag,
					CopySourceRange: `bytes=${start}-${end}`,
				}),
				{ abortSignal: options.abortSignal },
			),
		);
		const etag = providerString(copied.CopyPartResult?.ETag);
		if (!etag) {
			throw new Error(`Provider did not return an ETag for copied part ${partNumber}.`);
		}
		parts.push({ ETag: etag, PartNumber: partNumber });
	}
	await runSdk(() =>
		clients.destinationClient.send(
			new CompleteMultipartUploadCommand({
				Bucket: input.destinationBucket,
				Key: input.destinationKey,
				UploadId: uploadId,
				MultipartUpload: { Parts: parts },
			}),
			{ abortSignal: options.abortSignal },
		),
	);
}
