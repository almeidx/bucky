import { GetObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { contentDispositionForFilename } from "../../shared/modelFormatting.js";
import { isBucketVersioningVisible } from "../../shared/modelIntegrity.js";
import { objectDetailsToInspector } from "../../shared/modelObjectRows.js";
import { startsWithS3UriScheme } from "../../shared/modelPathHelpers.js";
import { clampPresignExpiry } from "../../shared/modelPresign.js";
import type { DirectJumpResult, HeadObjectDetails, PresignRequest, PresignResult } from "../../shared/types.js";
import { normalizeError } from "../errors/errors.js";
import { normalizeOptionalTrimmedString } from "../normalization.js";
import type { AdapterDirectJumpInput, AdapterObjectIdentity, S3OperationOptions } from "./s3Inputs.js";
import { listPrefix } from "./s3Listing.js";
import { bucketVersioning, getTags } from "./s3Metadata.js";
import {
	dateToIsoString,
	definedChecksum,
	providerNonNegativeNumber,
	providerStringRecord,
} from "./s3ProviderValues.js";
import { effectiveRegion, type S3Runtime } from "./s3Runtime.js";

export async function headObject(
	runtime: S3Runtime,
	identity: AdapterObjectIdentity,
	includeTags = false,
	options: S3OperationOptions = {},
): Promise<HeadObjectDetails> {
	const { client, connection } = await runtime.bundle(identity.connectionId, identity.bucket);
	try {
		const [head, versioning] = await Promise.all([
			runtime.runSdk(identity.connectionId, () =>
				client.send(
					new HeadObjectCommand({
						Bucket: identity.bucket,
						Key: identity.key,
						ChecksumMode: "ENABLED",
					}),
					{
						abortSignal: options.abortSignal,
					},
				),
			),
			bucketVersioning(runtime, identity, options).catch(() => undefined),
		]);
		const tags = includeTags ? await getTags(runtime, identity, options).catch(() => undefined) : undefined;
		return objectDetailsToInspector({
			bucket: identity.bucket,
			key: identity.key,
			size: providerNonNegativeNumber(head.ContentLength),
			lastModified: dateToIsoString(head.LastModified),
			etag: normalizeOptionalTrimmedString(head.ETag),
			checksum: definedChecksum({
				crc32: head.ChecksumCRC32,
				crc32c: head.ChecksumCRC32C,
				sha1: head.ChecksumSHA1,
				sha256: head.ChecksumSHA256,
			}),
			storageClass: normalizeOptionalTrimmedString(head.StorageClass),
			contentType: normalizeOptionalTrimmedString(head.ContentType),
			contentDisposition: normalizeOptionalTrimmedString(head.ContentDisposition),
			contentEncoding: normalizeOptionalTrimmedString(head.ContentEncoding),
			cacheControl: normalizeOptionalTrimmedString(head.CacheControl),
			metadata: providerStringRecord(head.Metadata),
			tags,
			versioningWarning: isBucketVersioningVisible(versioning)
				? "This bucket is versioned. Deletes create delete markers and metadata rewrites create new versions."
				: undefined,
			detectedRegion: effectiveRegion(connection, identity.bucket),
		});
	} catch (error) {
		throw normalizeError(error, "head object");
	}
}

export async function directJump(runtime: S3Runtime, input: AdapterDirectJumpInput): Promise<DirectJumpResult> {
	const { connectionId } = input;
	const { bucket, key } = parseJumpInput(input.bucket, input.input);
	if (key === "" || key.endsWith("/")) {
		const rows = await listPrefix(runtime, { connectionId, bucket, prefix: key });
		return { bucket, prefix: key, treatedAs: "prefix", rows };
	}
	try {
		await headObject(runtime, { connectionId, bucket, key });
		const slash = key.lastIndexOf("/");
		const prefix = slash === -1 ? "" : key.slice(0, slash + 1);
		const rows = await listPrefix(runtime, { connectionId, bucket, prefix });
		return {
			bucket,
			prefix,
			selectedKey: key,
			treatedAs: "object",
			rows,
		};
	} catch (error) {
		const normalized = normalizeError(error, "head object");
		if (normalized.category !== "not-found") {
			throw normalized;
		}
		const prefix = `${key}/`;
		const rows = await listPrefix(runtime, { connectionId, bucket, prefix });
		return { bucket, prefix, treatedAs: "prefix", rows };
	}
}

function parseJumpInput(currentBucket: string, value: string): { bucket: string; key: string } {
	if (startsWithS3UriScheme(value)) {
		const withoutScheme = value.slice("s3://".length);
		const slash = withoutScheme.indexOf("/");
		const bucket = normalizeS3UriBucketSegment(slash === -1 ? withoutScheme : withoutScheme.slice(0, slash));
		return slash === -1 ? { bucket, key: "" } : { bucket, key: withoutScheme.slice(slash + 1) };
	}
	return {
		bucket: currentBucket,
		key: value.startsWith("/") ? value.slice(1) : value,
	};
}

function normalizeS3UriBucketSegment(segment: string): string {
	let bucket = segment.trim();
	try {
		bucket = decodeURIComponent(bucket).trim();
	} catch {
		// A malformed escape is kept literally.
	}
	if (!bucket) {
		throw new Error("S3 URI bucket must not be empty.");
	}
	if (bucket.includes("/")) {
		throw new Error("S3 URI bucket must not contain path separators.");
	}
	return bucket;
}

export async function presign(runtime: S3Runtime, request: PresignRequest): Promise<PresignResult> {
	const { client, secret } = await runtime.bundle(request.connectionId, request.bucket);
	const { expiresInSeconds, warnings } = clampPresignExpiry(
		request,
		secret.sessionExpiresAt,
		Boolean(secret.sessionToken),
	);
	const command = new GetObjectCommand({
		Bucket: request.bucket,
		Key: request.key,
		ResponseContentDisposition: contentDispositionForFilename(request.filename),
	});
	return {
		url: await getSignedUrl(client, command, { expiresIn: expiresInSeconds }),
		expiresInSeconds,
		warnings,
	};
}
