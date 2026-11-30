import {
	DeleteObjectTaggingCommand,
	GetBucketVersioningCommand,
	GetObjectTaggingCommand,
	PutObjectTaggingCommand,
	type Tag,
} from "@aws-sdk/client-s3";
import { normalizeUserMetadataRecord } from "../../shared/modelMetadata.js";
import type { MetadataRewriteInput } from "../../shared/types.js";
import { normalizeOptionalTrimmedString } from "../normalization.js";
import { clientSideCopyObject, encodeCopySource, sdkStorageClass } from "./s3Copy.js";
import {
	copyObjectTaggingDirective,
	ensureObjectTaggingSupported,
	providerCapabilitiesFor,
} from "./s3CopyCapabilities.js";
import { sendCopyObjectWithTaggingFallback } from "./s3CopyFallback.js";
import type { AdapterBucketIdentity, AdapterObjectIdentity, S3OperationOptions } from "./s3Inputs.js";
import { providerString, providerTagSet } from "./s3ProviderValues.js";
import type { S3Runtime } from "./s3Runtime.js";

export async function bucketVersioning(
	runtime: S3Runtime,
	identity: AdapterBucketIdentity,
	options: S3OperationOptions = {},
): Promise<string | undefined> {
	const { client } = await runtime.bundle(identity.connectionId, identity.bucket);
	const response = await runtime.runSdk(identity.connectionId, () =>
		client.send(new GetBucketVersioningCommand({ Bucket: identity.bucket }), {
			abortSignal: options.abortSignal,
		}),
	);
	return providerString(response.Status);
}

export async function getTags(
	runtime: S3Runtime,
	identity: AdapterObjectIdentity,
	options: S3OperationOptions = {},
): Promise<Record<string, string>> {
	const { client, connection } = await runtime.bundle(identity.connectionId, identity.bucket);
	ensureObjectTaggingSupported(connection);
	const response = await runtime.runSdk(identity.connectionId, () =>
		client.send(new GetObjectTaggingCommand({ Bucket: identity.bucket, Key: identity.key }), {
			abortSignal: options.abortSignal,
		}),
	);
	return Object.fromEntries(providerTagSet(response.TagSet).map((tag) => [tag.Key, tag.Value]));
}

export async function putTags(
	runtime: S3Runtime,
	identity: AdapterObjectIdentity,
	tags: Record<string, string>,
	options: S3OperationOptions = {},
): Promise<void> {
	const { client, connection } = await runtime.bundle(identity.connectionId, identity.bucket);
	ensureObjectTaggingSupported(connection);
	const tagSet: Tag[] = Object.entries(tags).map(([Key, Value]) => ({ Key, Value }));
	if (tagSet.length > 0) {
		await runtime.runSdk(identity.connectionId, () =>
			client.send(
				new PutObjectTaggingCommand({
					Bucket: identity.bucket,
					Key: identity.key,
					Tagging: { TagSet: tagSet },
				}),
				{ abortSignal: options.abortSignal },
			),
		);
	} else {
		await runtime.runSdk(identity.connectionId, () =>
			client.send(new DeleteObjectTaggingCommand({ Bucket: identity.bucket, Key: identity.key }), {
				abortSignal: options.abortSignal,
			}),
		);
	}
}

export async function rewriteMetadata(
	runtime: S3Runtime,
	input: MetadataRewriteInput & S3OperationOptions,
): Promise<void> {
	const { client, connection } = await runtime.bundle(input.connectionId, input.bucket);
	const capabilities = providerCapabilitiesFor(connection);
	const clients = { sourceClient: client, destinationClient: client };
	const selfCopy = {
		sourceBucket: input.bucket,
		sourceKey: input.key,
		destinationBucket: input.bucket,
		destinationKey: input.key,
	};
	const replacement = {
		abortSignal: input.abortSignal,
		contentType: normalizeOptionalTrimmedString(input.contentType),
		contentDisposition: normalizeOptionalTrimmedString(input.contentDisposition),
		contentEncoding: normalizeOptionalTrimmedString(input.contentEncoding),
		cacheControl: normalizeOptionalTrimmedString(input.cacheControl),
		metadata: normalizeUserMetadataRecord(input.userMetadata),
		storageClass: sdkStorageClass(input.storageClass),
		runSdk: <T>(fn: () => Promise<T>) => runtime.runSdk(input.connectionId, fn),
	};
	if (!capabilities.singleCopyObject) {
		await clientSideCopyObject(clients, selfCopy, replacement);
		return;
	}
	await sendCopyObjectWithTaggingFallback({
		client,
		input: {
			Bucket: input.bucket,
			Key: input.key,
			CopySource: encodeCopySource(input.bucket, input.key),
			MetadataDirective: "REPLACE",
			...copyObjectTaggingDirective(capabilities),
			ContentType: replacement.contentType,
			ContentDisposition: replacement.contentDisposition,
			ContentEncoding: replacement.contentEncoding,
			CacheControl: replacement.cacheControl,
			Metadata: replacement.metadata,
			StorageClass: replacement.storageClass,
		},
		abortSignal: input.abortSignal,
		runSdk: replacement.runSdk,
		onUnsupportedTaggingDirective: capabilities.copyObjectTaggingFallback
			? async () => {
					await clientSideCopyObject(clients, selfCopy, { ...replacement, preserveSourceHeaders: false });
				}
			: undefined,
	});
}
