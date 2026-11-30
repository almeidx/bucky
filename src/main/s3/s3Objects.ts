import { DeleteObjectsCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { createObjectKey } from "../../shared/modelCreateObject.js";
import { makeObjectRow } from "../../shared/modelObjectRows.js";
import type { CreateObjectRequest, DeleteObjectOutcome, NormalizedError, ObjectRow } from "../../shared/types.js";
import { normalizeError } from "../errors/errors.js";
import { normalizeOptionalTrimmedString } from "../normalization.js";
import type { AdapterDeleteInput, AdapterPutObjectInput, S3OperationOptions } from "./s3Inputs.js";
import { providerString } from "./s3ProviderValues.js";
import type { S3Runtime } from "./s3Runtime.js";

// DeleteObjects accepts at most 1000 keys per request.
export const DELETE_OBJECTS_BATCH_SIZE = 1000;

export async function putObject(runtime: S3Runtime, input: AdapterPutObjectInput): Promise<void> {
	const { client } = await runtime.bundle(input.connectionId, input.bucket);
	await runtime.runSdk(input.connectionId, () =>
		client.send(
			new PutObjectCommand({
				Bucket: input.bucket,
				Key: input.key,
				Body: input.body,
				ContentLength: input.size,
			}),
			{ abortSignal: input.abortSignal },
		),
	);
}

export async function createObject(runtime: S3Runtime, input: CreateObjectRequest): Promise<ObjectRow> {
	const key = createObjectKey(input.prefix, input.name, input.kind);
	const { client } = await runtime.bundle(input.connectionId, input.bucket);
	try {
		const response = await runtime.runSdk(input.connectionId, () =>
			client.send(
				new PutObjectCommand({
					Bucket: input.bucket,
					Key: key,
					Body: "",
					ContentLength: 0,
					ContentType: input.kind === "text-file" ? "text/plain; charset=utf-8" : undefined,
					IfNoneMatch: "*",
				}),
			),
		);
		return makeObjectRow({
			key,
			prefix: input.prefix,
			type: input.kind === "folder" ? "prefix" : "object",
			size: 0,
			etag: normalizeOptionalTrimmedString(response.ETag),
			contentType: input.kind === "text-file" ? "text/plain; charset=utf-8" : undefined,
		});
	} catch (error) {
		const normalizedError = normalizeError(error, "create object");
		if (normalizedError.category === "precondition-failed") {
			throw createObjectConflictError(input.kind, input.name, normalizedError);
		}
		throw normalizedError;
	}
}

function createObjectConflictError(
	kind: CreateObjectRequest["kind"],
	name: string,
	error: NormalizedError,
): NormalizedError {
	return {
		...error,
		title: "Name already exists",
		message: `A ${kind === "folder" ? "folder" : "file"} named “${name}” already exists in this location.`,
		hint: "Choose a different name. The existing object was not changed.",
	};
}

export async function deleteObjects(
	runtime: S3Runtime,
	input: AdapterDeleteInput,
	options: S3OperationOptions = {},
): Promise<DeleteObjectOutcome[]> {
	const { client } = await runtime.bundle(input.connectionId, input.bucket);
	const outcomes: DeleteObjectOutcome[] = [];
	for (let index = 0; index < input.keys.length; index += DELETE_OBJECTS_BATCH_SIZE) {
		const batch = input.keys.slice(index, index + DELETE_OBJECTS_BATCH_SIZE);
		const response = await runtime.runSdk(input.connectionId, () =>
			client.send(
				new DeleteObjectsCommand({
					Bucket: input.bucket,
					Delete: {
						Objects: batch.map((Key) => ({ Key })),
						Quiet: false,
					},
				}),
				{ abortSignal: options.abortSignal },
			),
		);
		const failures = new Map(
			(response.Errors ?? []).flatMap((error) => {
				const key = providerString(error.Key);
				if (!key) {
					return [];
				}
				return [
					[
						key,
						normalizeError(
							{
								name: providerString(error.Code) ?? "DeleteObjectFailed",
								message: providerString(error.Message) ?? `Delete failed for ${key}.`,
							},
							"delete",
						),
					],
				];
			}),
		);
		for (const key of batch) {
			const error = failures.get(key);
			outcomes.push(
				error
					? {
							key,
							status: "failed",
							message: error.message,
							error,
						}
					: {
							key,
							status: "succeeded",
							message: "Delete request completed.",
						},
			);
		}
	}
	return outcomes;
}
