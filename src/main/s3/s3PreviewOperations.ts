import { GetObjectCommand } from "@aws-sdk/client-s3";
import { lookup as lookupMime } from "mime-types";
import { DEFAULT_PREVIEW_BYTE_LIMIT } from "../../shared/constants.js";
import type {
  ConnectionId,
  HeadObjectDetails,
  PreviewRequest,
  PreviewResult,
} from "../../shared/types.js";
import type { S3OperationOptions } from "./s3AdapterIdentityInputs.js";
import { normalizeAdapterPreviewRequest } from "./s3AdapterRequestInputs.js";
import type { S3ClientBundle } from "./s3ClientFactory.js";
import { previewBodyToBuffer } from "./s3PreviewBody.js";
import {
  previewReadErrorResult,
  previewResultFromBytes,
  previewTooLargeResult,
} from "./s3PreviewResultBuilders.js";
export { previewTooLargeResult } from "./s3PreviewResultBuilders.js";

export interface S3PreviewOperationsHost {
  bundle(connectionId: ConnectionId, bucket?: string): Promise<S3ClientBundle>;
  runSdk<T>(connectionId: ConnectionId, fn: () => Promise<T>): Promise<T>;
  headObject(
    connectionId: ConnectionId,
    bucket: string,
    key: string,
    includeTags?: boolean,
    options?: S3OperationOptions,
  ): Promise<HeadObjectDetails>;
}

export async function previewOperation(
  host: S3PreviewOperationsHost,
  request: PreviewRequest,
  options: S3OperationOptions = {},
): Promise<PreviewResult> {
  const normalized = normalizeAdapterPreviewRequest(request);
  const { client } = await host.bundle(normalized.connectionId, normalized.bucket);
  const head = await host.headObject(
    normalized.connectionId,
    normalized.bucket,
    normalized.key,
    false,
    {
      abortSignal: options.abortSignal,
    },
  );
  if ((head.size ?? 0) > DEFAULT_PREVIEW_BYTE_LIMIT) {
    return previewTooLargeResult({
      key: normalized.key,
      bytesFetched: 0,
      contentType: head.contentType,
    });
  }
  const response = await host.runSdk(normalized.connectionId, () =>
    client.send(
      new GetObjectCommand({
        Bucket: normalized.bucket,
        Key: normalized.key,
        Range: `bytes=0-${DEFAULT_PREVIEW_BYTE_LIMIT - 1}`,
      }),
      { abortSignal: options.abortSignal },
    ),
  );
  return previewResultFromBody({
    body: response.Body,
    contentType: inferPreviewContentType(response.ContentType, head.contentType, normalized.key),
    key: normalized.key,
  });
}

export function inferPreviewContentType(
  responseContentType: unknown,
  headContentType: string | undefined,
  key: string,
): string | undefined {
  return (
    normalizeOptionalProviderString(responseContentType) ??
    headContentType ??
    normalizeOptionalProviderString(lookupMime(key))
  );
}

export async function previewResultFromBody(input: {
  body: unknown;
  contentType: string | undefined;
  key: string;
}): Promise<PreviewResult> {
  let bytes: Buffer;
  try {
    bytes = await previewBodyToBuffer(input.body, DEFAULT_PREVIEW_BYTE_LIMIT);
  } catch (error) {
    return previewReadErrorResult(error, {
      contentType: input.contentType,
      key: input.key,
    });
  }
  return previewResultFromBytes({
    bytes,
    contentType: input.contentType,
    key: input.key,
  });
}

function normalizeOptionalProviderString(value: unknown): string | undefined {
  const normalized = typeof value === "string" ? value.trim() : undefined;
  return normalized || undefined;
}
