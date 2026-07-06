import { GetObjectCommand } from "@aws-sdk/client-s3";
import { DEFAULT_PREVIEW_BYTE_LIMIT } from "../../shared/constants.js";
import type {
  ConnectionId,
  HeadObjectDetails,
  PreviewRequest,
  PreviewResult,
} from "../../shared/types.js";
import { normalizeAdapterPreviewRequest, type S3OperationOptions } from "./s3AdapterInputs.js";
import type { S3ClientBundle } from "./s3ClientFactory.js";
import {
  inferPreviewContentType,
  previewResultFromBody,
  previewTooLargeResult,
} from "./s3Preview.js";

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
