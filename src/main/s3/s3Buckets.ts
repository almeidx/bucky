import { DeleteBucketCommand, HeadBucketCommand, ListBucketsCommand, ListObjectsV2Command } from "@aws-sdk/client-s3";
import type { BucketSummary, ConnectionId, ConnectionMetadata, ValidationResult } from "../../shared/types.js";
import { normalizeError } from "../errors/errors.js";
import { normalizeConnectionId } from "../normalization.js";
import type { AdapterBucketIdentity } from "./s3Inputs.js";
import { dateToIsoString, providerString } from "./s3ProviderValues.js";
import type { S3Runtime } from "./s3Runtime.js";

export async function listBuckets(runtime: S3Runtime, connectionId: ConnectionId): Promise<BucketSummary[]> {
	const { client, connection } = await runtime.bundle(connectionId);
	const response = await runtime
		.runSdk(connectionId, () => client.send(new ListBucketsCommand({})))
		.catch((error: unknown) => {
			const normalized = normalizeError(error, "list buckets");
			if (connection.pinnedBuckets.length > 0 && normalized.category === "access-denied") {
				runtime.logger.addDiagnostic({
					connectionId,
					operation: "list-buckets",
					endpoint: connection.endpoint,
					region: connection.region,
					message: "Bucket discovery failed; showing manually pinned buckets.",
					httpStatus: normalized.httpStatus,
					providerRequestId: normalized.providerRequestId,
					retryCount: normalized.retryCount,
					raw: normalized.redactedDetail,
				});
				return undefined;
			}
			throw error;
		});
	const discovered =
		response?.Buckets?.map((bucket) => ({
			name: providerString(bucket.Name) ?? "",
			status: "unverified" as const,
			creationDate: dateToIsoString(bucket.CreationDate),
			manuallyPinned: false,
		})).filter((bucket) => bucket.name.length > 0) ?? [];
	const pinned = await Promise.all(
		connection.pinnedBuckets
			.filter((bucket) => !discovered.some((candidate) => candidate.name === bucket))
			.map(async (bucket) => ({
				name: bucket,
				status: await validatePinnedBucket(runtime, connectionId, bucket),
				manuallyPinned: true,
			})),
	);
	return [...discovered, ...pinned];
}

async function validatePinnedBucket(
	runtime: S3Runtime,
	connectionId: ConnectionId,
	bucket: string,
): Promise<"verified" | "unverified"> {
	const { client } = await runtime.bundle(connectionId, bucket);
	try {
		await runtime.runSdk(connectionId, () => client.send(new HeadBucketCommand({ Bucket: bucket })));
		return "verified";
	} catch {
		try {
			await runtime.runSdk(connectionId, () =>
				client.send(
					new ListObjectsV2Command({
						Bucket: bucket,
						Prefix: "",
						Delimiter: "/",
						MaxKeys: 1,
					}),
				),
			);
			return "verified";
		} catch {
			return "unverified";
		}
	}
}

export async function headBucket(runtime: S3Runtime, identity: AdapterBucketIdentity): Promise<void> {
	const { client } = await runtime.bundle(identity.connectionId, identity.bucket);
	await runtime.runSdk(identity.connectionId, () => client.send(new HeadBucketCommand({ Bucket: identity.bucket })));
}

export async function deleteBucket(runtime: S3Runtime, identity: AdapterBucketIdentity): Promise<void> {
	const { client, connection } = await runtime.bundle(identity.connectionId, identity.bucket);
	try {
		await runtime.runSdk(identity.connectionId, () =>
			client.send(new DeleteBucketCommand({ Bucket: identity.bucket })),
		);
		runtime.logger.addDiagnostic({
			connectionId: identity.connectionId,
			bucket: identity.bucket,
			operation: "delete-bucket",
			endpoint: connection.endpoint,
			region: connection.region,
			message: `Deleted bucket ${identity.bucket}.`,
		});
	} catch (error) {
		const normalized = normalizeError(error, "delete bucket");
		runtime.logger.addDiagnostic({
			connectionId: identity.connectionId,
			bucket: identity.bucket,
			operation: "delete-bucket",
			endpoint: connection.endpoint,
			region: connection.region,
			httpStatus: normalized.httpStatus,
			providerRequestId: normalized.providerRequestId,
			retryCount: normalized.retryCount,
			message: normalized.message,
			raw: normalized.redactedDetail,
		});
		throw normalized;
	}
}

// Takes the raw id: a malformed one is reported as a failed validation, not thrown.
export async function testConnection(runtime: S3Runtime, connectionId: unknown): Promise<ValidationResult> {
	const started = performance.now();
	let normalizedConnectionId: ConnectionId | undefined;
	let connection: ConnectionMetadata | undefined;
	try {
		normalizedConnectionId = normalizeConnectionId(connectionId);
		// Capture before bundle creation: loading credentials can also fail or replace the record.
		connection = runtime.connection(normalizedConnectionId);
		const bundle = await runtime.bundle(normalizedConnectionId);
		const buckets = await listBuckets(runtime, normalizedConnectionId);
		const result: ValidationResult = {
			ok: true,
			checkedAt: new Date().toISOString(),
			message: `Connected. ${buckets.length} bucket(s) visible or pinned.`,
			buckets,
		};
		await runtime.configStore.patchConnectionValidation(connection, result);
		runtime.logger.addDiagnostic({
			connectionId: normalizedConnectionId,
			operation: "test-connection",
			endpoint: bundle.connection.endpoint,
			region: bundle.connection.region,
			durationMs: Math.round(performance.now() - started),
			message: result.message,
		});
		return result;
	} catch (error) {
		const normalized = normalizeError(error, "test connection");
		if (connection) {
			await runtime.configStore.patchConnectionValidation(connection, {
				ok: false,
				checkedAt: new Date().toISOString(),
				message: normalized.message,
				error: normalized,
			});
		}
		runtime.logger.addDiagnostic({
			connectionId: normalizedConnectionId,
			operation: "test-connection",
			endpoint: connection?.endpoint,
			region: connection?.region,
			durationMs: Math.round(performance.now() - started),
			httpStatus: normalized.httpStatus,
			providerRequestId: normalized.providerRequestId,
			retryCount: normalized.retryCount,
			message: normalized.message,
			raw: normalized.redactedDetail,
		});
		return {
			ok: false,
			checkedAt: new Date().toISOString(),
			message: normalized.message,
			error: normalized,
		};
	}
}

export async function rememberBucketRegion(
	runtime: S3Runtime,
	identity: AdapterBucketIdentity,
	region: string,
): Promise<ConnectionMetadata> {
	const connection = runtime.connection(identity.connectionId);
	const next: ConnectionMetadata = {
		...connection,
		bucketRegions: {
			...connection.bucketRegions,
			[identity.bucket]: region,
		},
		updatedAt: new Date().toISOString(),
	};
	await runtime.configStore.patchConnection(next);
	// Cached clients were built for the previous region of this bucket.
	runtime.invalidate(identity.connectionId);
	return structuredClone(next);
}
