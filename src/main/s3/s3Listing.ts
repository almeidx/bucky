import { ListObjectsV2Command } from "@aws-sdk/client-s3";
import { MAX_LIST_KEYS } from "../../shared/constants.js";
import { escapeKeyForDisplay } from "../../shared/modelTextEscaping.js";
import type { FolderSizeResult, ListPrefixInput, ListPrefixResult, ObjectRow } from "../../shared/types.js";
import { normalizeError } from "../errors/errors.js";
import { normalizeOptionalTrimmedString } from "../normalization.js";
import type { AdapterRecursiveListInput, S3OperationOptions } from "./s3Inputs.js";
import {
	commonPrefixToRow,
	dateToIsoString,
	objectToRow,
	providerContinuationToken,
	providerNonNegativeNumber,
	providerString,
} from "./s3ProviderValues.js";
import type { S3Runtime } from "./s3Runtime.js";

export interface RecursiveObjectSummary {
	key: string;
	size?: number;
	etag?: string;
	lastModified?: string;
}

export async function listPrefix(
	runtime: S3Runtime,
	input: ListPrefixInput,
	options: S3OperationOptions = {},
): Promise<ListPrefixResult> {
	const started = performance.now();
	const { client, connection } = await runtime.bundle(input.connectionId, input.bucket);
	try {
		const response = await runtime.runSdk(input.connectionId, () =>
			client.send(
				new ListObjectsV2Command({
					Bucket: input.bucket,
					Prefix: input.prefix,
					Delimiter: "/",
					MaxKeys: MAX_LIST_KEYS,
					ContinuationToken: input.continuationToken,
				}),
				{ abortSignal: options.abortSignal },
			),
		);
		const prefixRows = (response.CommonPrefixes ?? []).map((prefix) => commonPrefixToRow(prefix, input.prefix));
		const objectRows = (response.Contents ?? []).map((object) => objectToRow(object, input.prefix));
		const rows = [...prefixRows, ...objectRows].filter((row): row is ObjectRow => Boolean(row));
		const continuationToken = providerContinuationToken(response.NextContinuationToken);
		const isTruncated = response.IsTruncated === true && continuationToken !== undefined;
		runtime.logger.addDiagnostic({
			connectionId: input.connectionId,
			bucket: input.bucket,
			operation: "list-prefix",
			endpoint: connection.endpoint,
			region: connection.region,
			durationMs: Math.round(performance.now() - started),
			message: `Loaded ${rows.length} rows for ${input.bucket}/${escapeKeyForDisplay(input.prefix)}`,
		});
		await runtime.markSuccessfulOperation(
			connection,
			`Successfully listed ${input.bucket}/${escapeKeyForDisplay(input.prefix)}`,
		);
		return {
			bucket: input.bucket,
			prefix: input.prefix,
			rows,
			continuationToken: isTruncated ? continuationToken : undefined,
			isTruncated,
			loadedCount: rows.length,
			statusMessage: isTruncated
				? "More rows available."
				: response.IsTruncated === true
					? "Provider did not return a usable continuation token."
					: "End of prefix.",
		};
	} catch (error) {
		const normalized = normalizeError(error, "list prefix");
		runtime.logger.addDiagnostic({
			connectionId: input.connectionId,
			bucket: input.bucket,
			operation: "list-prefix",
			endpoint: connection.endpoint,
			region: connection.region,
			durationMs: Math.round(performance.now() - started),
			httpStatus: normalized.httpStatus,
			providerRequestId: normalized.providerRequestId,
			retryCount: normalized.retryCount,
			message: normalized.message,
			raw: normalized.redactedDetail,
		});
		throw normalized;
	}
}

export async function* listObjectsRecursive(
	runtime: S3Runtime,
	input: AdapterRecursiveListInput,
	options: S3OperationOptions = {},
): AsyncGenerator<RecursiveObjectSummary> {
	if (options.abortSignal?.aborted) {
		return;
	}
	const { client } = await runtime.bundle(input.connectionId, input.bucket);
	let continuationToken: string | undefined;
	do {
		if (options.abortSignal?.aborted) {
			return;
		}
		const response = await runtime.runSdk(input.connectionId, () =>
			client.send(
				new ListObjectsV2Command({
					Bucket: input.bucket,
					Prefix: input.prefix,
					MaxKeys: MAX_LIST_KEYS,
					ContinuationToken: continuationToken,
				}),
				{ abortSignal: options.abortSignal },
			),
		);
		for (const object of response.Contents ?? []) {
			if (options.abortSignal?.aborted) {
				return;
			}
			const key = providerString(object.Key);
			if (key) {
				yield {
					key,
					size: providerNonNegativeNumber(object.Size),
					etag: normalizeOptionalTrimmedString(object.ETag),
					lastModified: dateToIsoString(object.LastModified),
				};
			}
		}
		continuationToken = providerContinuationToken(response.NextContinuationToken);
	} while (continuationToken);
}

export async function calculateFolderSize(
	runtime: S3Runtime,
	input: AdapterRecursiveListInput,
	options: S3OperationOptions = {},
): Promise<FolderSizeResult> {
	let objectCount = 0;
	let totalBytes = 0;
	for await (const object of listObjectsRecursive(runtime, input, options)) {
		if (options.abortSignal?.aborted) {
			break;
		}
		objectCount += 1;
		totalBytes += object.size ?? 0;
	}
	return {
		bucket: input.bucket,
		prefix: input.prefix,
		objectCount,
		totalBytes,
	};
}
