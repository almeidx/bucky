import { GetObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { DEFAULT_PRESIGN_SECONDS, MAX_SIGV4_PRESIGN_SECONDS } from "../../shared/constants.js";
import { isBucketVersioningVisible } from "../../shared/modelIntegrity.js";
import { objectDetailsToInspector } from "../../shared/modelObjectRows.js";
import { startsWithS3UriScheme } from "../../shared/modelPathHelpers.js";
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
			// Versioning and tagging are optional extras: providers without those APIs still get an inspector.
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

export function clampPresignExpiry(
	request: PresignRequest,
	sessionExpiresAt?: string,
	hasSessionToken = Boolean(sessionExpiresAt),
): { expiresInSeconds: number; warnings: string[] } {
	const warnings: string[] = [];
	let max = MAX_SIGV4_PRESIGN_SECONDS;
	const requested = normalizePresignExpirySeconds(request.expiresInSeconds);
	if (hasSessionToken) {
		warnings.push("This connection uses temporary credentials; the URL expires when the session token expires.");
	}
	const sessionExpiry = sessionExpiresAt ? Date.parse(sessionExpiresAt) : undefined;
	if (sessionExpiry !== undefined && Number.isFinite(sessionExpiry)) {
		const remainingRaw = Math.floor((sessionExpiry - Date.now()) / 1000);
		if (remainingRaw <= 0) {
			warnings.push("Session expiration is already past; refresh credentials before sharing this URL.");
		}
		const remaining = Math.max(1, remainingRaw);
		max = Math.min(max, remaining);
	} else if (hasSessionToken && sessionExpiresAt) {
		warnings.push("Session expiration could not be parsed; expiry was not session-clamped.");
	}
	const expiresInSeconds = Math.max(1, Math.min(requested, max));
	if (expiresInSeconds !== requested) {
		warnings.push(`Expiry was clamped to ${formatDuration(expiresInSeconds)}.`);
	}
	return { expiresInSeconds, warnings };
}

function normalizePresignExpirySeconds(value: unknown): number {
	const parsed = Number(value);
	return Number.isFinite(parsed) ? Math.floor(parsed) : DEFAULT_PRESIGN_SECONDS;
}

export function contentDispositionForFilename(filename?: unknown): string | undefined {
	if (typeof filename !== "string") {
		return undefined;
	}
	const trimmed = filename.trim();
	const normalized = trimmed ? sanitizeContentDispositionFilename(trimmed) : undefined;
	if (!normalized) {
		return undefined;
	}
	const fallback = normalized
		.replace(/[^\x20-\x7e]/gu, "_")
		.replaceAll("\\", "\\\\")
		.replaceAll('"', '\\"');
	return `attachment; filename="${fallback}"; filename*=UTF-8''${encodeRfc5987Value(normalized)}`;
}

function formatDuration(seconds: number): string {
	if (seconds < 60) {
		return `${seconds}s`;
	}
	if (seconds < 3600) {
		return `${Math.round(seconds / 60)}m`;
	}
	if (seconds < 86_400) {
		return `${Math.round(seconds / 3600)}h`;
	}
	return `${Math.round(seconds / 86_400)}d`;
}

function encodeRfc5987Value(value: string): string {
	return encodeURIComponent(value).replace(
		/[!'()*]/gu,
		(character) => `%${character.codePointAt(0)?.toString(16).toUpperCase().padStart(2, "0")}`,
	);
}

function sanitizeContentDispositionFilename(value: string): string {
	let sanitized = "";
	for (const character of value) {
		const codePoint = character.codePointAt(0);
		sanitized +=
			character === "/" ||
			character === "\\" ||
			(codePoint !== undefined && (codePoint <= 31 || codePoint === 127 || (codePoint >= 128 && codePoint <= 159)))
				? "_"
				: character;
	}
	return sanitized;
}
