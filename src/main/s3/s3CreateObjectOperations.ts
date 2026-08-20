import { PutObjectCommand } from "@aws-sdk/client-s3";
import { createObjectKey } from "../../shared/modelCreateObject.js";
import { makeObjectRow } from "../../shared/modelObjectRows.js";
import type { CreateObjectRequest, NormalizedError, ObjectRow } from "../../shared/types.js";
import { normalizeError } from "../errors/errors.js";
import { normalizeAdapterCreateObjectInput } from "./s3AdapterMutationInputs.js";
import type { S3ObjectDataHost } from "./s3ObjectDataOperationTypes.js";
import { normalizeOptionalProviderString } from "./s3ProviderValues.js";

export async function createObjectOperation(
  host: S3ObjectDataHost,
  input: CreateObjectRequest,
): Promise<ObjectRow> {
  const normalized = normalizeAdapterCreateObjectInput(input);
  const key = createObjectKey(normalized.prefix, normalized.name, normalized.kind);
  const { client } = await host.bundle(normalized.connectionId, normalized.bucket);
  try {
    const response = await host.runSdk(normalized.connectionId, () =>
      client.send(
        new PutObjectCommand({
          Bucket: normalized.bucket,
          Key: key,
          Body: "",
          ContentLength: 0,
          ContentType: normalized.kind === "text-file" ? "text/plain; charset=utf-8" : undefined,
          IfNoneMatch: "*",
        }),
      ),
    );
    return makeObjectRow({
      key,
      prefix: normalized.prefix,
      type: normalized.kind === "folder" ? "prefix" : "object",
      size: 0,
      etag: normalizeOptionalProviderString(response.ETag),
      contentType: normalized.kind === "text-file" ? "text/plain; charset=utf-8" : undefined,
    });
  } catch (error) {
    const normalizedError = normalizeError(error, "create object");
    if (normalizedError.category === "precondition-failed") {
      throw createObjectConflictError(normalized.kind, normalized.name, normalizedError);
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
