import type {
  ConnectionId,
  DirectJumpResult,
  ListPrefixInput,
  ListPrefixResult,
} from "../../shared/types.js";
import { normalizeError } from "../errors/errors.js";
import type { S3OperationOptions } from "./s3AdapterIdentityInputs.js";
import { normalizeAdapterDirectJumpInput } from "./s3AdapterRequestInputs.js";
import { parentPrefix, parseJumpInput } from "./s3DirectJump.js";

export interface S3DirectJumpHost {
  listPrefix(input: ListPrefixInput, options?: S3OperationOptions): Promise<ListPrefixResult>;
  headObject(
    connectionId: ConnectionId,
    bucket: string,
    key: string,
    includeTags?: boolean,
    options?: S3OperationOptions,
  ): Promise<unknown>;
}

export async function directJumpOperation(
  host: S3DirectJumpHost,
  connectionId: ConnectionId,
  bucket: string,
  input: string,
): Promise<DirectJumpResult> {
  const normalizedInput = normalizeAdapterDirectJumpInput({ connectionId, bucket, input });
  const parsed = parseJumpInput(normalizedInput.bucket, normalizedInput.input);
  if (parsed.key === "") {
    const rows = await host.listPrefix({
      connectionId: normalizedInput.connectionId,
      bucket: parsed.bucket,
      prefix: "",
    });
    return { bucket: parsed.bucket, prefix: "", treatedAs: "prefix", rows };
  }
  if (parsed.key.endsWith("/")) {
    const rows = await host.listPrefix({
      connectionId: normalizedInput.connectionId,
      bucket: parsed.bucket,
      prefix: parsed.key,
    });
    return { bucket: parsed.bucket, prefix: parsed.key, treatedAs: "prefix", rows };
  }
  try {
    await host.headObject(normalizedInput.connectionId, parsed.bucket, parsed.key);
    const prefix = parentPrefix(parsed.key);
    const rows = await host.listPrefix({
      connectionId: normalizedInput.connectionId,
      bucket: parsed.bucket,
      prefix,
    });
    return {
      bucket: parsed.bucket,
      prefix,
      selectedKey: parsed.key,
      treatedAs: "object",
      rows,
    };
  } catch (error) {
    const normalized = normalizeError(error, "head object");
    if (normalized.category !== "not-found") {
      throw normalized;
    }
    const prefix = `${parsed.key}/`;
    const rows = await host.listPrefix({
      connectionId: normalizedInput.connectionId,
      bucket: parsed.bucket,
      prefix,
    });
    return { bucket: parsed.bucket, prefix, treatedAs: "prefix", rows };
  }
}
