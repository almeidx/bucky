import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CopyObjectCommand,
  CreateMultipartUploadCommand,
  DeleteBucketCommand,
  DeleteObjectTaggingCommand,
  DeleteObjectsCommand,
  GetBucketVersioningCommand,
  GetObjectCommand,
  GetObjectTaggingCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  ListBucketsCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  PutObjectTaggingCommand,
  S3Client,
  StorageClass as S3StorageClassValues,
  UploadPartCopyCommand,
  type CopyObjectCommandInput,
  type PutObjectCommandInput,
  type _Object,
  type CommonPrefix,
  type StorageClass as S3StorageClass,
  type Tag,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { NodeHttpHandler } from "@smithy/node-http-handler";
import { detect } from "chardet";
import { decode } from "iconv-lite";
import { lookup as lookupMime } from "mime-types";
import pLimit, { type LimitFunction } from "p-limit";
import { ProxyAgent } from "proxy-agent";
import { getProxyForUrl } from "proxy-from-env";
import { Agent as HttpAgent } from "node:http";
import { Agent as HttpsAgent } from "node:https";
import { readFile } from "node:fs/promises";
import { Readable } from "node:stream";
import type { ReadableStream as NodeReadableStream } from "node:stream/web";
import {
  DEFAULT_IMAGE_PIXEL_LIMIT,
  DEFAULT_PREVIEW_BYTE_LIMIT,
  DEFAULT_PREVIEW_TIMEOUT_MS,
  APP_NAME,
  APP_VERSION,
  MAX_LIST_KEYS,
  SINGLE_COPY_LIMIT_BYTES,
} from "../shared/constants.js";
import {
  clampPresignExpiry,
  connectionConcurrency,
  contentDispositionForFilename,
  escapeKeyForDisplay,
  isBucketVersioningVisible,
  makeObjectRow,
  normalizeUserMetadataRecord,
  objectDetailsToInspector,
  sanitizeControlText,
  validateMetadataRewrite,
  validateObjectTags,
} from "../shared/model.js";
import { isCloudflareR2Endpoint } from "../shared/providers.js";
import type {
  BucketSummary,
  ConnectionId,
  ConnectionMetadata,
  DeleteObjectOutcome,
  DirectJumpResult,
  HeadObjectDetails,
  ListPrefixInput,
  ListPrefixResult,
  MetadataRewriteInput,
  ObjectRow,
  PresignRequest,
  PresignResult,
  PreviewRequest,
  PreviewResult,
  SecretPayload,
  ValidationResult,
} from "../shared/types.js";
import type { ConfigStore } from "./configStore.js";
import { normalizeError } from "./errors.js";
import type { Logger } from "./logger.js";
import type { SecretStore } from "./secretStore.js";

interface ClientBundle {
  client: S3Client;
  connection: ConnectionMetadata;
  secret: SecretPayload;
}

interface S3OperationOptions {
  abortSignal?: AbortSignal;
}

interface AdapterObjectIdentity {
  connectionId: ConnectionId;
  bucket: string;
  key: string;
}

interface AdapterBucketIdentity {
  connectionId: ConnectionId;
  bucket: string;
}

interface AdapterCopyInput {
  connectionId: ConnectionId;
  sourceBucket: string;
  sourceKey: string;
  destinationBucket: string;
  destinationKey: string;
  size?: number;
  abortSignal?: AbortSignal;
}

interface AdapterPutObjectInput {
  connectionId: ConnectionId;
  bucket: string;
  key: string;
  body: Readable;
  size?: number;
  abortSignal?: AbortSignal;
}

interface AdapterDeleteInput {
  connectionId: ConnectionId;
  bucket: string;
  keys: string[];
}

interface MultipartCopyOptions extends S3OperationOptions {
  capabilities: ProviderCapabilities;
  runSdk<T>(fn: () => Promise<T>): Promise<T>;
}

interface ClientSideCopyOptions extends S3OperationOptions {
  preserveSourceHeaders?: boolean;
  contentType?: string;
  contentDisposition?: string;
  contentEncoding?: string;
  cacheControl?: string;
  metadata?: Record<string, string>;
  storageClass?: S3StorageClass;
  runSdk<T>(fn: () => Promise<T>): Promise<T>;
}

interface ProviderCapabilities {
  copyObjectTaggingDirective: boolean;
  copyObjectTaggingFallback: boolean;
  objectTagging: boolean;
  serverSideCopy: boolean;
  singleCopyObject: boolean;
}

interface NormalizedProviderTag {
  Key: string;
  Value: string;
}

export interface S3AdapterOptions {
  multipartCopyThresholdBytes?: number;
}

export class S3Adapter {
  private readonly limits = new Map<ConnectionId, LimitFunction>();
  private readonly multipartCopyThresholdBytes: number;

  constructor(
    private readonly configStore: ConfigStore,
    private readonly secretStore: SecretStore,
    private readonly logger: Logger,
    options: S3AdapterOptions = {},
  ) {
    this.multipartCopyThresholdBytes = normalizeMultipartCopyThresholdBytes(
      options.multipartCopyThresholdBytes,
    );
  }

  async testConnection(connectionId: ConnectionId): Promise<ValidationResult> {
    const started = performance.now();
    let normalizedConnectionId: ConnectionId | undefined;
    try {
      normalizedConnectionId = normalizeAdapterConnectionId(connectionId);
      const bundle = await this.bundle(normalizedConnectionId);
      const buckets = await this.listBuckets(normalizedConnectionId);
      const result: ValidationResult = {
        ok: true,
        checkedAt: new Date().toISOString(),
        message: `Connected. ${buckets.length} bucket(s) visible or pinned.`,
        buckets,
      };
      await this.markValidation(bundle.connection, result);
      this.logger.addDiagnostic({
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
      const connection = normalizedConnectionId
        ? this.configStore.findConnection(normalizedConnectionId)
        : undefined;
      if (connection) {
        await this.markValidation(connection, {
          ok: false,
          checkedAt: new Date().toISOString(),
          message: normalized.message,
          error: normalized,
        });
      }
      this.logger.addDiagnostic({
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

  async listBuckets(connectionId: ConnectionId): Promise<BucketSummary[]> {
    const normalizedConnectionId = normalizeAdapterConnectionId(connectionId);
    const { client, connection } = await this.bundle(normalizedConnectionId);
    const response = await this.limitFor(normalizedConnectionId)(() =>
      client.send(new ListBucketsCommand({})),
    ).catch((error: unknown) => {
      const normalized = normalizeError(error, "list buckets");
      if (connection.pinnedBuckets.length > 0 && normalized.category === "access-denied") {
        this.logger.addDiagnostic({
          connectionId: normalizedConnectionId,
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
        status: "verified" as const,
        creationDate: dateToIsoString(bucket.CreationDate),
        manuallyPinned: false,
      })).filter((bucket) => bucket.name.length > 0) ?? [];
    const pinned = await Promise.all(
      connection.pinnedBuckets
        .filter((bucket) => !discovered.some((candidate) => candidate.name === bucket))
        .map(async (bucket) => ({
          name: bucket,
          status: await this.validatePinnedBucket(normalizedConnectionId, bucket),
          manuallyPinned: true,
        })),
    );
    return [...discovered, ...pinned];
  }

  async headBucket(connectionId: ConnectionId, bucket: string): Promise<void> {
    const identity = normalizeAdapterBucketIdentity({ connectionId, bucket });
    const { client } = await this.bundle(identity.connectionId, identity.bucket);
    await this.limitFor(identity.connectionId)(() =>
      client.send(new HeadBucketCommand({ Bucket: identity.bucket })),
    );
  }

  async deleteBucket(connectionId: ConnectionId, bucket: string): Promise<void> {
    const identity = normalizeAdapterBucketIdentity({ connectionId, bucket });
    const { client, connection } = await this.bundle(identity.connectionId, identity.bucket);
    try {
      await this.limitFor(identity.connectionId)(() =>
        client.send(new DeleteBucketCommand({ Bucket: identity.bucket })),
      );
      this.logger.addDiagnostic({
        connectionId: identity.connectionId,
        bucket: identity.bucket,
        operation: "delete-bucket",
        endpoint: connection.endpoint,
        region: connection.region,
        message: `Deleted bucket ${identity.bucket}.`,
      });
    } catch (error) {
      const normalized = normalizeError(error, "delete bucket");
      this.logger.addDiagnostic({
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

  private async validatePinnedBucket(
    connectionId: ConnectionId,
    bucket: string,
  ): Promise<"verified" | "unverified"> {
    const { client } = await this.bundle(connectionId, bucket);
    try {
      await this.limitFor(connectionId)(() =>
        client.send(new HeadBucketCommand({ Bucket: bucket })),
      );
      return "verified";
    } catch {
      try {
        await this.limitFor(connectionId)(() =>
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

  async listPrefix(
    input: ListPrefixInput,
    options: S3OperationOptions = {},
  ): Promise<ListPrefixResult> {
    const started = performance.now();
    const normalizedInput = normalizeAdapterListPrefixInput(input);
    const { client, connection } = await this.bundle(
      normalizedInput.connectionId,
      normalizedInput.bucket,
    );
    try {
      const response = await this.limitFor(normalizedInput.connectionId)(() =>
        client.send(
          new ListObjectsV2Command({
            Bucket: normalizedInput.bucket,
            Prefix: normalizedInput.prefix,
            Delimiter: "/",
            MaxKeys: MAX_LIST_KEYS,
            ContinuationToken: normalizedInput.continuationToken,
          }),
          { abortSignal: options.abortSignal },
        ),
      );
      const prefixRows = (response.CommonPrefixes ?? []).map((prefix) =>
        commonPrefixToRow(prefix, normalizedInput.prefix),
      );
      const objectRows = (response.Contents ?? []).map((object) =>
        objectToRow(object, normalizedInput.prefix),
      );
      const rows = [...prefixRows, ...objectRows].filter((row): row is ObjectRow => Boolean(row));
      const continuationToken = providerContinuationToken(response.NextContinuationToken);
      const isTruncated = response.IsTruncated === true && continuationToken !== undefined;
      this.logger.addDiagnostic({
        connectionId: normalizedInput.connectionId,
        bucket: normalizedInput.bucket,
        operation: "list-prefix",
        endpoint: connection.endpoint,
        region: connection.region,
        durationMs: Math.round(performance.now() - started),
        message: `Loaded ${rows.length} rows for ${normalizedInput.bucket}/${escapeKeyForDisplay(normalizedInput.prefix)}`,
      });
      await this.markSuccessfulOperation(
        connection,
        `Successfully listed ${normalizedInput.bucket}/${escapeKeyForDisplay(normalizedInput.prefix)}`,
      );
      return {
        bucket: normalizedInput.bucket,
        prefix: normalizedInput.prefix,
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
      this.logger.addDiagnostic({
        connectionId: normalizedInput.connectionId,
        bucket: normalizedInput.bucket,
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

  async headObject(
    connectionId: ConnectionId,
    bucket: string,
    key: string,
    includeTags = false,
    options: S3OperationOptions = {},
  ): Promise<HeadObjectDetails> {
    const identity = normalizeAdapterObjectIdentity({ connectionId, bucket, key });
    const { client, connection } = await this.bundle(identity.connectionId, identity.bucket);
    const effectiveRegion = connection.bucketRegions[identity.bucket] ?? connection.region;
    try {
      const [head, versioning] = await Promise.all([
        this.limitFor(identity.connectionId)(() =>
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
        this.bucketVersioning(identity.connectionId, identity.bucket, options).catch(
          () => undefined,
        ),
      ]);
      const tags = includeTags
        ? await this.getTags(identity.connectionId, identity.bucket, identity.key, options).catch(
            () => undefined,
          )
        : undefined;
      return objectDetailsToInspector({
        bucket: identity.bucket,
        key: identity.key,
        size: providerNonNegativeNumber(head.ContentLength),
        lastModified: dateToIsoString(head.LastModified),
        etag: normalizeOptionalProviderString(head.ETag),
        checksum: definedChecksum({
          crc32: head.ChecksumCRC32,
          crc32c: head.ChecksumCRC32C,
          sha1: head.ChecksumSHA1,
          sha256: head.ChecksumSHA256,
        }),
        storageClass: normalizeOptionalProviderString(head.StorageClass),
        contentType: normalizeOptionalProviderString(head.ContentType),
        contentDisposition: normalizeOptionalProviderString(head.ContentDisposition),
        contentEncoding: normalizeOptionalProviderString(head.ContentEncoding),
        cacheControl: normalizeOptionalProviderString(head.CacheControl),
        metadata: providerStringRecord(head.Metadata),
        tags,
        versioningWarning: isBucketVersioningVisible(versioning)
          ? "This bucket is versioned. Deletes create delete markers and metadata rewrites create new versions."
          : undefined,
        detectedRegion: effectiveRegion,
      });
    } catch (error) {
      throw normalizeError(error, "head object");
    }
  }

  async directJump(
    connectionId: ConnectionId,
    bucket: string,
    input: string,
  ): Promise<DirectJumpResult> {
    const normalizedInput = normalizeAdapterDirectJumpInput({ connectionId, bucket, input });
    const parsed = parseJumpInput(normalizedInput.bucket, normalizedInput.input);
    if (parsed.key === "") {
      const rows = await this.listPrefix({
        connectionId: normalizedInput.connectionId,
        bucket: parsed.bucket,
        prefix: "",
      });
      return { bucket: parsed.bucket, prefix: "", treatedAs: "prefix", rows };
    }
    if (parsed.key.endsWith("/")) {
      const rows = await this.listPrefix({
        connectionId: normalizedInput.connectionId,
        bucket: parsed.bucket,
        prefix: parsed.key,
      });
      return { bucket: parsed.bucket, prefix: parsed.key, treatedAs: "prefix", rows };
    }
    try {
      await this.headObject(normalizedInput.connectionId, parsed.bucket, parsed.key);
      const prefix = parentPrefix(parsed.key);
      const rows = await this.listPrefix({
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
      const rows = await this.listPrefix({
        connectionId: normalizedInput.connectionId,
        bucket: parsed.bucket,
        prefix,
      });
      return { bucket: parsed.bucket, prefix, treatedAs: "prefix", rows };
    }
  }

  async preview(request: PreviewRequest, options: S3OperationOptions = {}): Promise<PreviewResult> {
    const normalized = normalizeAdapterPreviewRequest(request);
    const { client } = await this.bundle(normalized.connectionId, normalized.bucket);
    const head = await this.headObject(
      normalized.connectionId,
      normalized.bucket,
      normalized.key,
      false,
      {
        abortSignal: options.abortSignal,
      },
    );
    if ((head.size ?? 0) > DEFAULT_PREVIEW_BYTE_LIMIT) {
      return {
        kind: "too-large",
        title: normalized.key,
        bytesFetched: 0,
        contentType: head.contentType,
        message: "Object exceeds the preview byte cap. Download it to inspect the full content.",
      };
    }
    const response = await this.limitFor(normalized.connectionId)(() =>
      client.send(
        new GetObjectCommand({
          Bucket: normalized.bucket,
          Key: normalized.key,
          Range: `bytes=0-${DEFAULT_PREVIEW_BYTE_LIMIT - 1}`,
        }),
        { abortSignal: options.abortSignal },
      ),
    );
    const contentType =
      normalizeOptionalProviderString(response.ContentType) ??
      head.contentType ??
      normalizeOptionalProviderString(lookupMime(normalized.key));
    let bytes: Buffer;
    try {
      bytes = await streamToBuffer(response.Body, DEFAULT_PREVIEW_BYTE_LIMIT);
    } catch (error) {
      if (error instanceof PreviewByteLimitError) {
        return {
          kind: "too-large",
          title: normalized.key,
          contentType,
          bytesFetched: DEFAULT_PREVIEW_BYTE_LIMIT,
          message: "Object exceeds the preview byte cap. Download it to inspect the full content.",
        };
      }
      if (error instanceof PreviewTimeoutError) {
        return {
          kind: "error",
          title: normalized.key,
          contentType,
          bytesFetched: 0,
          message: "Preview timed out. Download the object to inspect the full content.",
        };
      }
      return {
        kind: "error",
        title: normalized.key,
        contentType,
        bytesFetched: 0,
        message:
          "Preview could not read object bytes safely. Download the object to inspect the full content.",
      };
    }
    if (contentType?.toLowerCase().startsWith("image/")) {
      const image = imagePreviewInfo(bytes, contentType, normalized.key);
      if (!image) {
        return {
          kind: "unsupported",
          title: normalized.key,
          contentType,
          bytesFetched: bytes.byteLength,
          message: "Unsupported image preview format. Download the object to inspect it.",
        };
      }
      if (image.width * image.height > DEFAULT_IMAGE_PIXEL_LIMIT) {
        return {
          kind: "too-large",
          title: normalized.key,
          contentType,
          bytesFetched: bytes.byteLength,
          message: `Image dimensions ${image.width.toLocaleString()} x ${image.height.toLocaleString()} exceed the preview pixel cap. Download it to inspect the full content.`,
        };
      }
      return {
        kind: "image",
        title: normalized.key,
        contentType,
        bytesFetched: bytes.byteLength,
        dataUrl: `data:${image.mediaType};base64,${bytes.toString("base64")}`,
      };
    }
    if (isTextual(contentType, normalized.key)) {
      const text = decodePreviewText(bytes, contentType);
      if (text === undefined) {
        return {
          kind: "unsupported",
          title: normalized.key,
          contentType,
          bytesFetched: bytes.byteLength,
          message: "Text preview could not be decoded safely. Download the object to inspect it.",
        };
      }
      return {
        kind: textualPreviewKind(contentType, normalized.key),
        title: normalized.key,
        contentType,
        bytesFetched: bytes.byteLength,
        text,
      };
    }
    return {
      kind: "unsupported",
      title: normalized.key,
      contentType,
      bytesFetched: bytes.byteLength,
      message: "Unsupported preview type. Download the object to inspect it.",
    };
  }

  async presign(request: PresignRequest): Promise<PresignResult> {
    const normalized = normalizeAdapterPresignRequest(request);
    const { client, secret } = await this.bundle(normalized.connectionId, normalized.bucket);
    const { expiresInSeconds, warnings } = clampPresignExpiry(
      normalized,
      secret.sessionExpiresAt,
      Boolean(secret.sessionToken),
    );
    const command = new GetObjectCommand({
      Bucket: normalized.bucket,
      Key: normalized.key,
      ResponseContentDisposition: contentDispositionForFilename(normalized.filename),
    });
    return {
      url: await getSignedUrl(client, command, { expiresIn: expiresInSeconds }),
      expiresInSeconds,
      warnings,
    };
  }

  async deleteObjects(
    connectionId: ConnectionId,
    bucket: string,
    keys: string[],
    options: S3OperationOptions = {},
  ): Promise<DeleteObjectOutcome[]> {
    const normalized = normalizeAdapterDeleteInput({ connectionId, bucket, keys });
    const { client } = await this.bundle(normalized.connectionId, normalized.bucket);
    const outcomes: DeleteObjectOutcome[] = [];
    for (let index = 0; index < normalized.keys.length; index += 1000) {
      const batch = normalized.keys.slice(index, index + 1000);
      const response = await this.limitFor(normalized.connectionId)(() =>
        client.send(
          new DeleteObjectsCommand({
            Bucket: normalized.bucket,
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
                message: "Deleted current version.",
              },
        );
      }
    }
    return outcomes;
  }

  async *listObjectsRecursive(
    connectionId: ConnectionId,
    bucket: string,
    prefix: string,
    options: S3OperationOptions = {},
  ): AsyncGenerator<{ key: string; size?: number; etag?: string; lastModified?: string }> {
    const normalized = normalizeAdapterRecursiveListInput({ connectionId, bucket, prefix });
    if (options.abortSignal?.aborted) {
      return;
    }
    const { client } = await this.bundle(normalized.connectionId, normalized.bucket);
    let continuationToken: string | undefined;
    do {
      if (options.abortSignal?.aborted) {
        return;
      }
      const response = await this.limitFor(normalized.connectionId)(() =>
        client.send(
          new ListObjectsV2Command({
            Bucket: normalized.bucket,
            Prefix: normalized.prefix,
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
            etag: normalizeOptionalProviderString(object.ETag),
            lastModified: dateToIsoString(object.LastModified),
          };
        }
      }
      continuationToken = providerContinuationToken(response.NextContinuationToken);
    } while (continuationToken);
  }

  async copyObject(input: AdapterCopyInput): Promise<void> {
    const normalized = normalizeAdapterCopyInput(input);
    const { client: destinationClient, connection } = await this.bundle(
      normalized.connectionId,
      normalized.destinationBucket,
    );
    const capabilities = providerCapabilitiesFor(connection);
    const runSdk = <T>(fn: () => Promise<T>) => this.limitFor(normalized.connectionId)(fn);
    if (!capabilities.serverSideCopy || !capabilities.singleCopyObject) {
      const { client: sourceClient } =
        normalized.sourceBucket === normalized.destinationBucket
          ? { client: destinationClient }
          : await this.bundle(normalized.connectionId, normalized.sourceBucket);
      await clientSideCopyObject({ sourceClient, destinationClient }, normalized, {
        abortSignal: normalized.abortSignal,
        runSdk,
      });
      return;
    }
    if ((normalized.size ?? 0) > this.multipartCopyThresholdBytes) {
      const { client: sourceClient } =
        normalized.sourceBucket === normalized.destinationBucket
          ? { client: destinationClient }
          : await this.bundle(normalized.connectionId, normalized.sourceBucket);
      try {
        await multipartCopyObject(
          { sourceClient, destinationClient },
          normalized,
          normalized.size!,
          {
            abortSignal: normalized.abortSignal,
            capabilities,
            runSdk,
          },
        );
      } catch (error) {
        if (
          !isUnsupportedServerSideCopyError(error) &&
          !isUnsupportedProviderOperationError(error)
        ) {
          throw error;
        }
        await clientSideCopyObject({ sourceClient, destinationClient }, normalized, {
          abortSignal: normalized.abortSignal,
          runSdk,
        });
      }
      return;
    }
    await sendCopyObjectWithTaggingFallback({
      client: destinationClient,
      input: {
        Bucket: normalized.destinationBucket,
        Key: normalized.destinationKey,
        CopySource: encodeCopySource(normalized.sourceBucket, normalized.sourceKey),
        MetadataDirective: "COPY",
        ...copyObjectTaggingDirective(capabilities),
      },
      abortSignal: normalized.abortSignal,
      runSdk,
      onUnsupportedTaggingDirective: capabilities.copyObjectTaggingFallback
        ? async () => {
            const { client: sourceClient } =
              normalized.sourceBucket === normalized.destinationBucket
                ? { client: destinationClient }
                : await this.bundle(normalized.connectionId, normalized.sourceBucket);
            await clientSideCopyObject({ sourceClient, destinationClient }, normalized, {
              abortSignal: normalized.abortSignal,
              runSdk,
            });
          }
        : undefined,
    });
  }

  async putObject(input: AdapterPutObjectInput): Promise<void> {
    const normalized = normalizeAdapterPutObjectInput(input);
    const { client } = await this.bundle(normalized.connectionId, normalized.bucket);
    await this.limitFor(normalized.connectionId)(() =>
      client.send(
        new PutObjectCommand({
          Bucket: normalized.bucket,
          Key: normalized.key,
          Body: normalized.body,
          ContentLength: normalized.size,
        }),
        { abortSignal: normalized.abortSignal },
      ),
    );
  }

  async getTags(
    connectionId: ConnectionId,
    bucket: string,
    key: string,
    options: S3OperationOptions = {},
  ): Promise<Record<string, string>> {
    const identity = normalizeAdapterObjectIdentity({ connectionId, bucket, key });
    const { client, connection } = await this.bundle(identity.connectionId, identity.bucket);
    ensureObjectTaggingSupported(connection);
    const response = await this.limitFor(identity.connectionId)(() =>
      client.send(new GetObjectTaggingCommand({ Bucket: identity.bucket, Key: identity.key }), {
        abortSignal: options.abortSignal,
      }),
    );
    return Object.fromEntries(providerTagSet(response.TagSet).map((tag) => [tag.Key, tag.Value]));
  }

  async putTags(
    connectionId: ConnectionId,
    bucket: string,
    key: string,
    tags: Record<string, string>,
    options: S3OperationOptions = {},
  ): Promise<void> {
    const warnings = validateObjectTags(tags);
    if (warnings.length > 0) {
      throw new Error(warnings.join(" "));
    }
    const identity = normalizeAdapterObjectIdentity({ connectionId, bucket, key });
    const { client, connection } = await this.bundle(identity.connectionId, identity.bucket);
    ensureObjectTaggingSupported(connection);
    const tagSet: Tag[] = Object.entries(tags).map(([Key, Value]) => ({ Key, Value }));
    if (tagSet.length > 0) {
      await this.limitFor(identity.connectionId)(() =>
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
      await this.limitFor(identity.connectionId)(() =>
        client.send(
          new DeleteObjectTaggingCommand({ Bucket: identity.bucket, Key: identity.key }),
          {
            abortSignal: options.abortSignal,
          },
        ),
      );
    }
  }

  async rewriteMetadata(input: MetadataRewriteInput & S3OperationOptions): Promise<void> {
    const warnings = validateMetadataRewrite(input).filter(isBlockingMetadataRewriteWarning);
    if (warnings.length > 0) {
      throw new Error(warnings.join(" "));
    }
    const identity = normalizeAdapterObjectIdentity(input);
    const { client, connection } = await this.bundle(identity.connectionId, identity.bucket);
    const capabilities = providerCapabilitiesFor(connection);
    const metadata = normalizeUserMetadataRecord(input.userMetadata);
    const contentType = normalizeOptionalHeaderValue(input.contentType);
    const contentDisposition = normalizeOptionalHeaderValue(input.contentDisposition);
    const contentEncoding = normalizeOptionalHeaderValue(input.contentEncoding);
    const cacheControl = normalizeOptionalHeaderValue(input.cacheControl);
    const storageClass = sdkStorageClass(input.storageClass);
    const runSdk = <T>(fn: () => Promise<T>) => this.limitFor(identity.connectionId)(fn);
    if (!capabilities.singleCopyObject) {
      await clientSideCopyObject(
        { sourceClient: client, destinationClient: client },
        {
          sourceBucket: identity.bucket,
          sourceKey: identity.key,
          destinationBucket: identity.bucket,
          destinationKey: identity.key,
        },
        {
          abortSignal: input.abortSignal,
          contentType,
          contentDisposition,
          contentEncoding,
          cacheControl,
          metadata,
          storageClass,
          runSdk,
        },
      );
      return;
    }
    await sendCopyObjectWithTaggingFallback({
      client,
      input: {
        Bucket: identity.bucket,
        Key: identity.key,
        CopySource: encodeCopySource(identity.bucket, identity.key),
        MetadataDirective: "REPLACE",
        ...copyObjectTaggingDirective(capabilities),
        ContentType: contentType,
        ContentDisposition: contentDisposition,
        ContentEncoding: contentEncoding,
        CacheControl: cacheControl,
        Metadata: metadata,
        StorageClass: storageClass,
      },
      abortSignal: input.abortSignal,
      runSdk,
      onUnsupportedTaggingDirective: capabilities.copyObjectTaggingFallback
        ? async () => {
            await clientSideCopyObject(
              { sourceClient: client, destinationClient: client },
              {
                sourceBucket: identity.bucket,
                sourceKey: identity.key,
                destinationBucket: identity.bucket,
                destinationKey: identity.key,
              },
              {
                abortSignal: input.abortSignal,
                contentType,
                contentDisposition,
                contentEncoding,
                cacheControl,
                metadata,
                storageClass,
                preserveSourceHeaders: false,
                runSdk,
              },
            );
          }
        : undefined,
    });
  }

  async bucketVersioning(
    connectionId: ConnectionId,
    bucket: string,
    options: S3OperationOptions = {},
  ): Promise<string | undefined> {
    const identity = normalizeAdapterBucketIdentity({ connectionId, bucket });
    const { client } = await this.bundle(identity.connectionId, identity.bucket);
    const response = await this.limitFor(identity.connectionId)(() =>
      client.send(new GetBucketVersioningCommand({ Bucket: identity.bucket }), {
        abortSignal: options.abortSignal,
      }),
    );
    return providerString(response.Status);
  }

  async rememberBucketRegion(
    connectionId: ConnectionId,
    bucket: unknown,
    region: unknown,
  ): Promise<ConnectionMetadata> {
    const normalizedConnectionId = normalizeAdapterConnectionId(connectionId);
    const normalizedBucket = normalizeRememberedRegionPart(bucket, "Bucket");
    const normalizedRegion = normalizeRememberedRegionPart(region, "Region");
    const connection = this.configStore.findConnection(normalizedConnectionId);
    if (!connection) {
      throw new Error("Connection not found.");
    }
    const next: ConnectionMetadata = {
      ...connection,
      bucketRegions: {
        ...connection.bucketRegions,
        [normalizedBucket]: normalizedRegion,
      },
      updatedAt: new Date().toISOString(),
    };
    await this.configStore.patchConnection(next);
    return structuredClone(next);
  }

  async bundle(connectionId: ConnectionId, bucket?: string): Promise<ClientBundle> {
    const normalizedConnectionId = normalizeAdapterConnectionId(connectionId);
    const normalizedBucket =
      bucket === undefined ? undefined : normalizeAdapterRequiredString(bucket, "Bucket");
    const connection = this.configStore.findConnection(normalizedConnectionId);
    if (!connection) {
      throw new Error("Connection not found.");
    }
    const region =
      normalizedBucket && connection.bucketRegions[normalizedBucket]
        ? connection.bucketRegions[normalizedBucket]
        : connection.region;
    const secret = await this.secretStore.loadSecret(connection);
    const client = new S3Client({
      endpoint: connection.endpoint || undefined,
      region,
      forcePathStyle: connection.addressing === "path",
      credentials: {
        accessKeyId: secret.accessKeyId,
        secretAccessKey: secret.secretAccessKey,
        sessionToken: secret.sessionToken,
      },
      requestHandler: await createRequestHandler(connection),
      customUserAgent: `${APP_NAME}/${APP_VERSION} Electron/${
        process.versions.electron ?? "unknown"
      }`,
    });
    return { client, connection, secret };
  }

  private async markValidation(
    connection: ConnectionMetadata,
    result: ValidationResult,
  ): Promise<void> {
    await this.configStore.patchConnection({
      ...connection,
      status: result.ok ? "verified" : "error",
      lastValidation: result,
      updatedAt: new Date().toISOString(),
    });
  }

  private async markSuccessfulOperation(
    connection: ConnectionMetadata,
    message: string,
  ): Promise<void> {
    if (connection.status === "verified") {
      return;
    }
    await this.markValidation(connection, {
      ok: true,
      checkedAt: new Date().toISOString(),
      message,
    });
  }

  private limitFor(connectionId: ConnectionId): LimitFunction {
    const existing = this.limits.get(connectionId);
    if (existing) {
      return existing;
    }
    const limit = pLimit(connectionConcurrency());
    this.limits.set(connectionId, limit);
    return limit;
  }
}

async function createRequestHandler(connection: ConnectionMetadata): Promise<NodeHttpHandler> {
  const ca = connection.customCaBundlePath
    ? await readCustomCaBundle(connection.customCaBundlePath)
    : undefined;
  const httpAgent = new ProxyAgent({
    httpAgent: new HttpAgent({ keepAlive: true }),
    httpsAgent: new HttpsAgent({
      keepAlive: true,
      ca,
      rejectUnauthorized: !connection.skipTlsVerify,
    }),
    getProxyForUrl,
  });
  const httpsAgent = new ProxyAgent({
    httpAgent: new HttpAgent({ keepAlive: true }),
    httpsAgent: new HttpsAgent({
      keepAlive: true,
      ca,
      rejectUnauthorized: !connection.skipTlsVerify,
    }),
    getProxyForUrl,
  });
  return new NodeHttpHandler({ httpAgent, httpsAgent });
}

const DEFAULT_PROVIDER_CAPABILITIES: ProviderCapabilities = {
  copyObjectTaggingDirective: true,
  copyObjectTaggingFallback: true,
  objectTagging: true,
  serverSideCopy: true,
  singleCopyObject: true,
};

const PROVIDER_CAPABILITIES: Partial<
  Record<ConnectionMetadata["provider"], Partial<ProviderCapabilities>>
> = {
  "cloudflare-r2": {
    copyObjectTaggingDirective: false,
    copyObjectTaggingFallback: true,
    objectTagging: false,
    serverSideCopy: false,
    singleCopyObject: false,
  },
};

function providerCapabilitiesFor(
  connection: Pick<ConnectionMetadata, "provider" | "endpoint">,
): ProviderCapabilities {
  return {
    ...DEFAULT_PROVIDER_CAPABILITIES,
    ...PROVIDER_CAPABILITIES[connection.provider],
    ...(isCloudflareR2Endpoint(connection.endpoint) ? PROVIDER_CAPABILITIES["cloudflare-r2"] : {}),
  };
}

function copyObjectTaggingDirective(
  capabilities: ProviderCapabilities,
): { TaggingDirective: "COPY" } | Record<string, never> {
  return capabilities.copyObjectTaggingDirective ? { TaggingDirective: "COPY" } : {};
}

function ensureObjectTaggingSupported(connection: ConnectionMetadata): void {
  if (!providerCapabilitiesFor(connection).objectTagging) {
    throw new Error("Object tags are not supported by this provider.");
  }
}

export async function sendCopyObjectWithTaggingFallback(input: {
  client: S3Client;
  input: CopyObjectCommandInput;
  abortSignal?: AbortSignal;
  runSdk<T>(fn: () => Promise<T>): Promise<T>;
  onUnsupportedTaggingDirective?: () => Promise<void>;
}): Promise<void> {
  try {
    await input.runSdk(() =>
      input.client.send(new CopyObjectCommand(input.input), { abortSignal: input.abortSignal }),
    );
  } catch (error) {
    const taggingDirectiveUnsupported = isUnsupportedCopyTaggingDirectiveError(error);
    if (
      taggingDirectiveUnsupported &&
      input.onUnsupportedTaggingDirective &&
      shouldStreamCopyAfterTaggingDirectiveError(error)
    ) {
      await input.onUnsupportedTaggingDirective();
      return;
    }
    if (
      !taggingDirectiveUnsupported &&
      input.onUnsupportedTaggingDirective &&
      isUnsupportedServerSideCopyError(error)
    ) {
      await input.onUnsupportedTaggingDirective();
      return;
    }
    if (
      !taggingDirectiveUnsupported &&
      !(input.input.TaggingDirective && isUnsupportedProviderOperationError(error))
    ) {
      throw error;
    }
    if (!input.input.TaggingDirective) {
      if (input.onUnsupportedTaggingDirective) {
        await input.onUnsupportedTaggingDirective();
        return;
      }
      throw error;
    }
    const retryInput: CopyObjectCommandInput = { ...input.input };
    delete retryInput.TaggingDirective;
    try {
      await input.runSdk(() =>
        input.client.send(new CopyObjectCommand(retryInput), { abortSignal: input.abortSignal }),
      );
    } catch (retryError) {
      if (
        input.onUnsupportedTaggingDirective &&
        (isUnsupportedCopyTaggingDirectiveError(retryError) ||
          isUnsupportedServerSideCopyError(retryError) ||
          isUnsupportedProviderOperationError(retryError))
      ) {
        await input.onUnsupportedTaggingDirective();
        return;
      }
      throw retryError;
    }
  }
}

function isUnsupportedCopyTaggingDirectiveError(error: unknown): boolean {
  const text = providerErrorSearchText(error);
  return hasCopyTaggingDirectiveMarker(text) && isUnsupportedProviderOperationText(text);
}

function shouldStreamCopyAfterTaggingDirectiveError(error: unknown): boolean {
  const text = providerErrorSearchText(error);
  return (
    hasCopyTaggingDirectiveMarker(text) && text.includes("copy") && text.includes("not implemented")
  );
}

function hasCopyTaggingDirectiveMarker(text: string): boolean {
  return (
    text.includes("x-amz-tagging-directive") ||
    text.includes("taggingdirective") ||
    text.includes("tagging directive") ||
    text.includes("tagging-directive")
  );
}

function isUnsupportedServerSideCopyError(error: unknown): boolean {
  const text = providerErrorSearchText(error);
  return (
    isUnsupportedProviderOperationText(text) &&
    (text.includes("copyobject") ||
      text.includes("copy object") ||
      text.includes("uploadpartcopy") ||
      text.includes("upload part copy") ||
      text.includes("multipart copy") ||
      text.includes("part copy") ||
      text.includes("x-amz-copy-source") ||
      text.includes("copy-source"))
  );
}

function isUnsupportedProviderOperationError(error: unknown): boolean {
  return isUnsupportedProviderOperationText(providerErrorSearchText(error));
}

function isUnsupportedProviderOperationText(text: string): boolean {
  return (
    text.includes("notimplemented") ||
    text.includes("not implemented") ||
    text.includes("unsupported") ||
    text.includes("not supported")
  );
}

function providerErrorSearchText(error: unknown): string {
  const parts: string[] = [];
  collectProviderErrorText(error, parts, new Set(), 0);
  return parts.join(" ").toLowerCase();
}

const PROVIDER_ERROR_TEXT_KEYS = [
  "name",
  "message",
  "Code",
  "code",
  "Header",
  "Value",
  "$metadata",
  "$response",
  "cause",
] as const;

function collectProviderErrorText(
  value: unknown,
  parts: string[],
  seen: Set<object>,
  depth: number,
): void {
  if (parts.length > 200 || depth > 4) {
    return;
  }
  if (typeof value === "string") {
    parts.push(value);
    return;
  }
  if (typeof value === "number" || typeof value === "boolean") {
    parts.push(String(value));
    return;
  }
  if (!value || typeof value !== "object") {
    return;
  }
  if (seen.has(value)) {
    return;
  }
  seen.add(value);
  if (value instanceof Error) {
    parts.push(value.name, value.message);
    collectProviderErrorText(value.cause, parts, seen, depth + 1);
  }
  const record = value as Record<string, unknown>;
  for (const key of PROVIDER_ERROR_TEXT_KEYS) {
    collectProviderErrorProperty(record, key, parts, seen, depth);
  }
  const knownKeys = new Set<string>(PROVIDER_ERROR_TEXT_KEYS);
  for (const [key, entryValue] of Object.entries(record).slice(0, 64)) {
    if (knownKeys.has(key)) {
      continue;
    }
    parts.push(key);
    collectProviderErrorText(entryValue, parts, seen, depth + 1);
  }
}

function collectProviderErrorProperty(
  record: Record<string, unknown>,
  key: string,
  parts: string[],
  seen: Set<object>,
  depth: number,
): void {
  if (!(key in record)) {
    return;
  }
  let entryValue: unknown;
  try {
    entryValue = record[key];
  } catch {
    return;
  }
  parts.push(key);
  collectProviderErrorText(entryValue, parts, seen, depth + 1);
}

async function readCustomCaBundle(path: string): Promise<Buffer> {
  try {
    return await readFile(path);
  } catch (error) {
    throw new Error(`Custom CA bundle could not be read: ${path}`, { cause: error });
  }
}

function commonPrefixToRow(prefix: CommonPrefix, currentPrefix: string): ObjectRow | undefined {
  const key = providerString(prefix.Prefix);
  if (!key) {
    return undefined;
  }
  return makeObjectRow({
    key,
    prefix: currentPrefix,
    type: "prefix",
  });
}

function objectToRow(object: _Object, currentPrefix: string): ObjectRow | undefined {
  const key = providerString(object.Key);
  if (!key) {
    return undefined;
  }
  const size = providerNonNegativeNumber(object.Size);
  return makeObjectRow({
    key,
    prefix: currentPrefix,
    type: key.endsWith("/") && size === 0 ? "folder-marker" : "object",
    size,
    lastModified: dateToIsoString(object.LastModified),
    etag: normalizeOptionalProviderString(object.ETag),
    storageClass: normalizeOptionalProviderString(object.StorageClass),
  });
}

function providerString(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

function normalizeOptionalProviderString(value: unknown): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed || undefined;
}

function normalizeOptionalHeaderValue(value: unknown): string | undefined {
  return normalizeOptionalProviderString(value);
}

function providerContinuationToken(value: unknown): string | undefined {
  const token = providerString(value)?.trim();
  return token ? token : undefined;
}

function providerNonNegativeNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : undefined;
}

function providerStringRecord(value: unknown): Record<string, string> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }
  const entries: [string, string][] = [];
  const seen = new Set<string>();
  for (const [key, entryValue] of Object.entries(value as Record<string, unknown>)) {
    const normalizedKey = key.trim();
    const duplicateKey = seen.has(normalizedKey.toLowerCase());
    if (normalizedKey && !duplicateKey && typeof entryValue === "string") {
      seen.add(normalizedKey.toLowerCase());
      entries.push([normalizedKey, entryValue]);
    }
  }
  return Object.fromEntries(entries);
}

function providerTagSet(tags: unknown): NormalizedProviderTag[] {
  if (!Array.isArray(tags)) {
    return [];
  }
  const normalized: NormalizedProviderTag[] = [];
  for (const tag of tags) {
    if (!isRecord(tag)) {
      continue;
    }
    const key = providerString(tag.Key);
    if (!key?.trim()) {
      continue;
    }
    const value = tag.Value === undefined ? "" : providerString(tag.Value);
    if (value === undefined) {
      continue;
    }
    normalized.push({ Key: key, Value: value });
  }
  return normalized;
}

function normalizeAdapterPresignRequest(input: unknown): PresignRequest {
  if (!isRecord(input)) {
    throw new Error("Presign request must be an object.");
  }
  const identity = normalizeAdapterObjectIdentity(input);
  const request: PresignRequest = {
    ...identity,
    expiresInSeconds:
      typeof input.expiresInSeconds === "number" ? input.expiresInSeconds : Number.NaN,
  };
  if (typeof input.filename === "string") {
    request.filename = input.filename;
  }
  return request;
}

function normalizeAdapterPreviewRequest(input: unknown): PreviewRequest {
  if (!isRecord(input)) {
    throw new Error("Preview request must be an object.");
  }
  return normalizeAdapterObjectIdentity(input);
}

function normalizeAdapterCopyInput(input: AdapterCopyInput): AdapterCopyInput {
  const source = normalizeAdapterObjectIdentity({
    connectionId: input.connectionId,
    bucket: input.sourceBucket,
    key: input.sourceKey,
  });
  const destination = normalizeAdapterObjectIdentity({
    connectionId: source.connectionId,
    bucket: input.destinationBucket,
    key: input.destinationKey,
  });
  return {
    connectionId: source.connectionId,
    sourceBucket: source.bucket,
    sourceKey: source.key,
    destinationBucket: destination.bucket,
    destinationKey: destination.key,
    size: input.size,
    abortSignal: input.abortSignal,
  };
}

function normalizeAdapterPutObjectInput(input: AdapterPutObjectInput): AdapterPutObjectInput {
  const identity = normalizeAdapterObjectIdentity(input);
  if (!(input.body instanceof Readable)) {
    throw new Error("Upload body must be a readable stream.");
  }
  const normalized: AdapterPutObjectInput = {
    ...identity,
    body: input.body,
    abortSignal: input.abortSignal,
  };
  if (input.size !== undefined) {
    if (typeof input.size !== "number" || !Number.isFinite(input.size) || input.size < 0) {
      throw new Error("Upload size must be a non-negative number.");
    }
    normalized.size = input.size;
  }
  return normalized;
}

function normalizeAdapterDeleteInput(input: AdapterDeleteInput): AdapterDeleteInput {
  const identity = {
    connectionId: normalizeAdapterRequiredString(
      input.connectionId,
      "Connection id",
    ) as ConnectionId,
    bucket: normalizeAdapterRequiredString(input.bucket, "Bucket"),
  };
  if (!Array.isArray(input.keys)) {
    throw new Error("Delete keys must be an array.");
  }
  if (input.keys.length === 0) {
    throw new Error("Delete keys must not be empty.");
  }
  return {
    ...identity,
    keys: input.keys.map((key) => normalizeAdapterObjectKey(key)),
  };
}

function normalizeAdapterListPrefixInput(input: unknown): ListPrefixInput {
  if (!isRecord(input)) {
    throw new Error("Prefix list input must be an object.");
  }
  const normalized: ListPrefixInput = {
    connectionId: normalizeAdapterRequiredString(
      input.connectionId,
      "Connection id",
    ) as ConnectionId,
    bucket: normalizeAdapterRequiredString(input.bucket, "Bucket"),
    prefix: normalizeAdapterPrefix(input.prefix),
  };
  if (input.continuationToken !== undefined) {
    normalized.continuationToken = normalizeAdapterContinuationToken(input.continuationToken);
  }
  return normalized;
}

function normalizeAdapterRecursiveListInput(input: {
  connectionId?: unknown;
  bucket?: unknown;
  prefix?: unknown;
}): Pick<ListPrefixInput, "connectionId" | "bucket" | "prefix"> {
  return {
    connectionId: normalizeAdapterRequiredString(
      input.connectionId,
      "Connection id",
    ) as ConnectionId,
    bucket: normalizeAdapterRequiredString(input.bucket, "Bucket"),
    prefix: normalizeAdapterPrefix(input.prefix),
  };
}

function normalizeAdapterDirectJumpInput(input: {
  connectionId?: unknown;
  bucket?: unknown;
  input?: unknown;
}): { connectionId: ConnectionId; bucket: string; input: string } {
  if (typeof input.input !== "string") {
    throw new Error("Path must be a string.");
  }
  return {
    connectionId: normalizeAdapterRequiredString(
      input.connectionId,
      "Connection id",
    ) as ConnectionId,
    bucket: normalizeAdapterRequiredString(input.bucket, "Bucket"),
    input: input.input,
  };
}

function normalizeAdapterConnectionId(value: unknown): ConnectionId {
  return normalizeAdapterRequiredString(value, "Connection id") as ConnectionId;
}

function normalizeAdapterBucketIdentity(input: {
  connectionId?: unknown;
  bucket?: unknown;
}): AdapterBucketIdentity {
  return {
    connectionId: normalizeAdapterConnectionId(input.connectionId),
    bucket: normalizeAdapterRequiredString(input.bucket, "Bucket"),
  };
}

function normalizeAdapterObjectIdentity(input: {
  connectionId?: unknown;
  bucket?: unknown;
  key?: unknown;
}): AdapterObjectIdentity {
  return {
    connectionId: normalizeAdapterRequiredString(
      input.connectionId,
      "Connection id",
    ) as ConnectionId,
    bucket: normalizeAdapterRequiredString(input.bucket, "Bucket"),
    key: normalizeAdapterObjectKey(input.key),
  };
}

function normalizeAdapterRequiredString(value: unknown, label: string): string {
  if (typeof value !== "string") {
    throw new Error(`${label} must be a string.`);
  }
  const trimmed = value.trim();
  if (!trimmed) {
    throw new Error(`${label} must not be empty.`);
  }
  return trimmed;
}

function normalizeAdapterObjectKey(value: unknown): string {
  if (typeof value !== "string") {
    throw new Error("Object key must be a string.");
  }
  if (value.length === 0) {
    throw new Error("Object key must not be empty.");
  }
  return value;
}

function normalizeAdapterPrefix(value: unknown): string {
  if (typeof value !== "string") {
    throw new Error("Prefix must be a string.");
  }
  return value;
}

function normalizeAdapterContinuationToken(value: unknown): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error("Continuation token must be a non-empty string.");
  }
  return value.trim();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function isBlockingMetadataRewriteWarning(warning: string): boolean {
  return (
    warning === "User metadata must be an object." ||
    warning === "User metadata values must be strings." ||
    warning === "User metadata keys cannot be empty." ||
    warning === "User metadata keys are case-insensitive and must be unique." ||
    warning.startsWith("Metadata rewrite is unavailable for ")
  );
}

function sdkStorageClass(value: string | undefined): S3StorageClass | undefined {
  if (!value) {
    return undefined;
  }
  const normalized = value
    .trim()
    .replace(/[\s-]+/gu, "_")
    .toUpperCase();
  return Object.values(S3StorageClassValues).find(
    (storageClass): storageClass is S3StorageClass => storageClass === normalized,
  );
}

function dateToIsoString(value: unknown): string | undefined {
  if (!(value instanceof Date) || !Number.isFinite(value.getTime())) {
    return undefined;
  }
  return value.toISOString();
}

function parseJumpInput(currentBucket: string, value: string): { bucket: string; key: string } {
  if (startsWithS3UriScheme(value)) {
    const withoutScheme = value.slice("s3://".length);
    const slash = withoutScheme.indexOf("/");
    const bucket = normalizeS3UriBucketSegment(
      slash === -1 ? withoutScheme : withoutScheme.slice(0, slash),
    );
    return slash === -1 ? { bucket, key: "" } : { bucket, key: withoutScheme.slice(slash + 1) };
  }
  return {
    bucket: currentBucket,
    key: value.startsWith("/") ? value.slice(1) : value,
  };
}

function startsWithS3UriScheme(value: string): boolean {
  return value.slice(0, "s3://".length).toLowerCase() === "s3://";
}

function normalizeS3UriBucketSegment(segment: string): string {
  const trimmed = segment.trim();
  const bucket = decodeURIComponentOrOriginal(trimmed).trim();
  if (!bucket) {
    throw new Error("S3 URI bucket must not be empty.");
  }
  if (bucket.includes("/")) {
    throw new Error("S3 URI bucket must not contain path separators.");
  }
  return bucket;
}

function decodeURIComponentOrOriginal(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function parentPrefix(key: string): string {
  const slash = key.lastIndexOf("/");
  return slash === -1 ? "" : key.slice(0, slash + 1);
}

function encodeCopySource(bucket: string, key: string): string {
  return `${bucket}/${key.split("/").map(encodeURIComponent).join("/")}`;
}

async function clientSideCopyObject(
  clients: {
    sourceClient: S3Client;
    destinationClient: S3Client;
  },
  input: {
    sourceBucket: string;
    sourceKey: string;
    destinationBucket: string;
    destinationKey: string;
  },
  options: ClientSideCopyOptions,
): Promise<void> {
  const source = await options.runSdk(() =>
    clients.sourceClient.send(
      new GetObjectCommand({ Bucket: input.sourceBucket, Key: input.sourceKey }),
      {
        abortSignal: options.abortSignal,
      },
    ),
  );
  if (!source.Body) {
    throw new Error("Provider did not return an object body for client-side copy.");
  }
  const preserveSourceHeaders = options.preserveSourceHeaders !== false;
  const putInput: PutObjectCommandInput = {
    Bucket: input.destinationBucket,
    Key: input.destinationKey,
    Body: source.Body,
    ContentLength: providerNonNegativeNumber(source.ContentLength),
    ContentType: preserveSourceHeaders
      ? (options.contentType ?? normalizeOptionalProviderString(source.ContentType))
      : options.contentType,
    ContentDisposition: preserveSourceHeaders
      ? (options.contentDisposition ?? normalizeOptionalProviderString(source.ContentDisposition))
      : options.contentDisposition,
    ContentEncoding: preserveSourceHeaders
      ? (options.contentEncoding ?? normalizeOptionalProviderString(source.ContentEncoding))
      : options.contentEncoding,
    CacheControl: preserveSourceHeaders
      ? (options.cacheControl ?? normalizeOptionalProviderString(source.CacheControl))
      : options.cacheControl,
    Metadata:
      options.metadata ?? (preserveSourceHeaders ? providerStringRecord(source.Metadata) : {}),
    StorageClass: preserveSourceHeaders
      ? (options.storageClass ??
        sdkStorageClass(normalizeOptionalProviderString(source.StorageClass)))
      : options.storageClass,
  };
  await options.runSdk(() =>
    clients.destinationClient.send(new PutObjectCommand(putInput), {
      abortSignal: options.abortSignal,
    }),
  );
}

async function multipartCopyObject(
  clients: {
    sourceClient: S3Client;
    destinationClient: S3Client;
  },
  input: {
    sourceBucket: string;
    sourceKey: string;
    destinationBucket: string;
    destinationKey: string;
  },
  size: number,
  options: MultipartCopyOptions,
): Promise<void> {
  const runSdk = options.runSdk;
  const source = encodeCopySource(input.sourceBucket, input.sourceKey);
  const shouldPreserveTags = options.capabilities.objectTagging;
  const [head, tags] = await Promise.all([
    runSdk(() =>
      clients.sourceClient.send(
        new HeadObjectCommand({ Bucket: input.sourceBucket, Key: input.sourceKey }),
        {
          abortSignal: options.abortSignal,
        },
      ),
    ),
    shouldPreserveTags
      ? runSdk(() =>
          clients.sourceClient.send(
            new GetObjectTaggingCommand({ Bucket: input.sourceBucket, Key: input.sourceKey }),
            {
              abortSignal: options.abortSignal,
            },
          ),
        )
          .then((response) => providerTagSet(response.TagSet))
          .catch(() => [])
      : Promise.resolve([]),
  ]);
  const created = await runSdk(() =>
    clients.destinationClient.send(
      new CreateMultipartUploadCommand({
        Bucket: input.destinationBucket,
        Key: input.destinationKey,
        ContentType: normalizeOptionalProviderString(head.ContentType),
        ContentDisposition: normalizeOptionalProviderString(head.ContentDisposition),
        ContentEncoding: normalizeOptionalProviderString(head.ContentEncoding),
        CacheControl: normalizeOptionalProviderString(head.CacheControl),
        Metadata: providerStringRecord(head.Metadata),
        ...(shouldPreserveTags ? { Tagging: encodeTagging(tags) } : {}),
      }),
      { abortSignal: options.abortSignal },
    ),
  );
  const uploadId = providerString(created.UploadId);
  if (!uploadId) {
    throw new Error("Provider did not return a multipart upload id.");
  }
  const partSize = multipartCopyPartSize(size);
  const parts: Array<{ ETag: string; PartNumber: number }> = [];
  try {
    for (let start = 0, partNumber = 1; start < size; start += partSize, partNumber += 1) {
      const end = Math.min(size - 1, start + partSize - 1);
      const copied = await runSdk(() =>
        clients.destinationClient.send(
          new UploadPartCopyCommand({
            Bucket: input.destinationBucket,
            Key: input.destinationKey,
            UploadId: uploadId,
            PartNumber: partNumber,
            CopySource: source,
            CopySourceRange: `bytes=${start}-${end}`,
          }),
          { abortSignal: options.abortSignal },
        ),
      );
      const etag = providerString(copied.CopyPartResult?.ETag);
      if (!etag) {
        throw new Error(`Provider did not return an ETag for copied part ${partNumber}.`);
      }
      parts.push({ ETag: etag, PartNumber: partNumber });
    }
    await runSdk(() =>
      clients.destinationClient.send(
        new CompleteMultipartUploadCommand({
          Bucket: input.destinationBucket,
          Key: input.destinationKey,
          UploadId: uploadId,
          MultipartUpload: { Parts: parts },
        }),
        { abortSignal: options.abortSignal },
      ),
    );
  } catch (error) {
    await runSdk(() =>
      clients.destinationClient.send(
        new AbortMultipartUploadCommand({
          Bucket: input.destinationBucket,
          Key: input.destinationKey,
          UploadId: uploadId,
        }),
      ),
    ).catch(() => undefined);
    throw error;
  }
}

function multipartCopyPartSize(size: number): number {
  return Math.max(SINGLE_COPY_LIMIT_BYTES, Math.ceil(size / 10_000));
}

function normalizeMultipartCopyThresholdBytes(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 1) {
    return SINGLE_COPY_LIMIT_BYTES;
  }
  return Math.min(SINGLE_COPY_LIMIT_BYTES, Math.floor(value));
}

function encodeTagging(tags: readonly NormalizedProviderTag[]): string | undefined {
  const params = new URLSearchParams();
  for (const tag of tags) {
    params.set(tag.Key, tag.Value);
  }
  const encoded = params.toString();
  return encoded || undefined;
}

class PreviewByteLimitError extends Error {
  constructor() {
    super("Preview exceeded byte limit.");
  }
}

class PreviewTimeoutError extends Error {
  constructor() {
    super("Preview timed out.");
  }
}

function normalizeRememberedRegionPart(value: unknown, label: "Bucket" | "Region"): string {
  if (typeof value !== "string") {
    throw new Error(`${label} must be a string.`);
  }
  const trimmed = value.trim();
  if (!trimmed) {
    throw new Error(`${label} must not be empty.`);
  }
  return trimmed;
}

async function streamToBuffer(
  body: unknown,
  limit: number,
  timeoutMs = DEFAULT_PREVIEW_TIMEOUT_MS,
): Promise<Buffer> {
  if (!body) {
    return Buffer.alloc(0);
  }
  const inline = inlinePreviewBodyToBuffer(body);
  if (inline) {
    if (inline.byteLength > limit) {
      throw new PreviewByteLimitError();
    }
    return inline;
  }
  const blob = await blobPreviewBodyToBuffer(body, limit, timeoutMs);
  if (blob) {
    return blob;
  }
  const stream = previewBodyToReadable(body);
  let rejectTimeout: (error: PreviewTimeoutError) => void = () => undefined;
  const timeoutPromise = new Promise<never>((_resolve, reject) => {
    rejectTimeout = reject;
  });
  const timeout = setTimeout(() => {
    const error = new PreviewTimeoutError();
    stream.destroy(error);
    rejectTimeout(error);
  }, timeoutMs);
  try {
    return await Promise.race([readStreamToBuffer(stream, limit), timeoutPromise]);
  } finally {
    clearTimeout(timeout);
  }
}

function inlinePreviewBodyToBuffer(body: unknown): Buffer | undefined {
  if (Buffer.isBuffer(body)) {
    return body;
  }
  if (body instanceof Uint8Array) {
    return Buffer.from(body);
  }
  if (body instanceof ArrayBuffer) {
    return Buffer.from(body);
  }
  if (ArrayBuffer.isView(body)) {
    return Buffer.from(body.buffer, body.byteOffset, body.byteLength);
  }
  if (typeof body === "string") {
    return Buffer.from(body);
  }
  return undefined;
}

async function blobPreviewBodyToBuffer(
  body: unknown,
  limit: number,
  timeoutMs: number,
): Promise<Buffer | undefined> {
  if (!isSizedBlobLike(body)) {
    return undefined;
  }
  if (body.size > limit) {
    throw new PreviewByteLimitError();
  }
  const buffer = Buffer.from(await previewTimeout(body.arrayBuffer(), timeoutMs));
  if (buffer.byteLength > limit) {
    throw new PreviewByteLimitError();
  }
  return buffer;
}

async function previewTimeout<T>(operation: Promise<T>, timeoutMs: number): Promise<T> {
  let rejectTimeout: (error: PreviewTimeoutError) => void = () => undefined;
  const timeoutPromise = new Promise<never>((_resolve, reject) => {
    rejectTimeout = reject;
  });
  const timeout = setTimeout(() => {
    rejectTimeout(new PreviewTimeoutError());
  }, timeoutMs);
  try {
    return await Promise.race([operation, timeoutPromise]);
  } finally {
    clearTimeout(timeout);
  }
}

function isSizedBlobLike(body: unknown): body is {
  size: number;
  arrayBuffer: () => Promise<ArrayBuffer>;
} {
  return Boolean(
    body &&
    typeof body === "object" &&
    typeof (body as { size?: unknown }).size === "number" &&
    Number.isFinite((body as { size: number }).size) &&
    (body as { size: number }).size >= 0 &&
    typeof (body as { arrayBuffer?: unknown }).arrayBuffer === "function",
  );
}

function previewBodyToReadable(body: unknown): Readable {
  if (body instanceof Readable) {
    return body;
  }
  if (isWebReadableStream(body)) {
    return Readable.fromWeb(body);
  }
  if (isAsyncIterable(body)) {
    return Readable.from(body);
  }
  if (isIterable(body)) {
    return Readable.from(body);
  }
  throw new Error("Provider did not return a readable preview body.");
}

function isWebReadableStream(body: unknown): body is NodeReadableStream {
  return Boolean(
    body &&
    typeof body === "object" &&
    typeof (body as { getReader?: unknown }).getReader === "function",
  );
}

function isAsyncIterable(body: unknown): body is AsyncIterable<unknown> {
  return Boolean(
    body &&
    (typeof body === "object" || typeof body === "function") &&
    typeof (body as { [Symbol.asyncIterator]?: unknown })[Symbol.asyncIterator] === "function",
  );
}

function isIterable(body: unknown): body is Iterable<unknown> {
  return Boolean(
    body &&
    (typeof body === "object" || typeof body === "function") &&
    typeof (body as { [Symbol.iterator]?: unknown })[Symbol.iterator] === "function",
  );
}

async function readStreamToBuffer(stream: Readable, limit: number): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of stream) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buffer.byteLength;
    if (total > limit) {
      throw new PreviewByteLimitError();
    }
    chunks.push(buffer);
  }
  return Buffer.concat(chunks);
}

function decodePreviewText(bytes: Buffer, contentType: string | undefined): string | undefined {
  const declaredCharset = charsetFromContentType(contentType);
  if (declaredCharset) {
    const decoded = decodePreviewTextWithEncoding(bytes, declaredCharset);
    if (decoded !== undefined) {
      return decoded;
    }
  }
  try {
    const detectedEncoding = normalizePreviewEncoding(detect(bytes));
    if (detectedEncoding) {
      const decoded = decodePreviewTextWithEncoding(bytes, detectedEncoding);
      if (decoded !== undefined) {
        return decoded;
      }
    }
  } catch {
    // Detection failures fall back to UTF-8 below.
  }
  return decodePreviewTextWithEncoding(bytes, "utf8");
}

function decodePreviewTextWithEncoding(bytes: Buffer, encoding: string): string | undefined {
  try {
    return sanitizeControlText(decode(bytes, encoding));
  } catch {
    return undefined;
  }
}

const CHARSET_PARAMETER_PATTERN = /(?:^|;)\s*charset\s*=\s*(?:"([^"]*)"|([^;]*))/iu;
const MAX_PREVIEW_ENCODING_LABEL_LENGTH = 64;

function charsetFromContentType(contentType: string | undefined): string | undefined {
  const match = CHARSET_PARAMETER_PATTERN.exec(contentType ?? "");
  if (!match) {
    return undefined;
  }
  return normalizePreviewEncoding(match[1] ?? match[2]);
}

function normalizePreviewEncoding(value: unknown): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }
  const encoding = value.trim().toLowerCase();
  return encoding &&
    encoding.length <= MAX_PREVIEW_ENCODING_LABEL_LENGTH &&
    !hasControlCharacter(encoding)
    ? encoding
    : undefined;
}

function hasControlCharacter(value: string): boolean {
  return Array.from(value).some((character) => {
    const code = character.charCodeAt(0);
    return code < 0x20 || code === 0x7f;
  });
}

type ImagePreviewInfo = {
  width: number;
  height: number;
  mediaType: "image/gif" | "image/jpeg" | "image/png" | "image/webp";
};

function imagePreviewInfo(
  bytes: Buffer,
  contentType: string,
  key: string,
): ImagePreviewInfo | undefined {
  const detected = imagePreviewInfoFromBytes(bytes);
  if (detected) {
    return detected;
  }
  const lowerType = contentType.toLowerCase();
  const lowerKey = key.toLowerCase();
  if (lowerType.includes("png") || lowerKey.endsWith(".png")) {
    return imagePreviewInfoOrUndefined(pngDimensions(bytes), "image/png");
  }
  if (lowerType.includes("gif") || lowerKey.endsWith(".gif")) {
    return imagePreviewInfoOrUndefined(gifDimensions(bytes), "image/gif");
  }
  if (lowerType.includes("jpeg") || lowerType.includes("jpg") || /\.jpe?g$/iu.test(lowerKey)) {
    return imagePreviewInfoOrUndefined(jpegDimensions(bytes), "image/jpeg");
  }
  if (lowerType.includes("webp") || lowerKey.endsWith(".webp")) {
    return imagePreviewInfoOrUndefined(webpDimensions(bytes), "image/webp");
  }
  return undefined;
}

function imagePreviewInfoFromBytes(bytes: Buffer): ImagePreviewInfo | undefined {
  if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return imagePreviewInfoOrUndefined(pngDimensions(bytes), "image/png");
  }
  if (bytes.subarray(0, 3).equals(Buffer.from("GIF"))) {
    return imagePreviewInfoOrUndefined(gifDimensions(bytes), "image/gif");
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    return imagePreviewInfoOrUndefined(jpegDimensions(bytes), "image/jpeg");
  }
  if (
    bytes.subarray(0, 4).equals(Buffer.from("RIFF")) ||
    bytes.subarray(8, 12).equals(Buffer.from("WEBP"))
  ) {
    return imagePreviewInfoOrUndefined(webpDimensions(bytes), "image/webp");
  }
  return undefined;
}

function imagePreviewInfoOrUndefined(
  dimensions: { width: number; height: number } | undefined,
  mediaType: ImagePreviewInfo["mediaType"],
): ImagePreviewInfo | undefined {
  return dimensions ? { ...dimensions, mediaType } : undefined;
}

function pngDimensions(bytes: Buffer): { width: number; height: number } | undefined {
  if (
    bytes.byteLength < 24 ||
    !bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
  ) {
    return undefined;
  }
  const width = bytes.readUInt32BE(16);
  const height = bytes.readUInt32BE(20);
  return dimensionsOrUndefined(width, height);
}

function gifDimensions(bytes: Buffer): { width: number; height: number } | undefined {
  if (bytes.byteLength < 10 || !bytes.subarray(0, 3).equals(Buffer.from("GIF"))) {
    return undefined;
  }
  return dimensionsOrUndefined(bytes.readUInt16LE(6), bytes.readUInt16LE(8));
}

function jpegDimensions(bytes: Buffer): { width: number; height: number } | undefined {
  if (bytes.byteLength < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
    return undefined;
  }
  let offset = 2;
  while (offset + 1 < bytes.byteLength) {
    if (bytes[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    const marker = bytes[offset + 1];
    offset += 2;
    if (marker === undefined || marker === 0xd9 || marker === 0xda) {
      break;
    }
    if (marker >= 0xd0 && marker <= 0xd7) {
      continue;
    }
    if (offset + 2 > bytes.byteLength) {
      break;
    }
    const length = bytes.readUInt16BE(offset);
    if (length < 2 || offset + length > bytes.byteLength) {
      break;
    }
    const isStartOfFrame =
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf);
    if (isStartOfFrame) {
      if (length < 7) {
        break;
      }
      const height = bytes.readUInt16BE(offset + 3);
      const width = bytes.readUInt16BE(offset + 5);
      return dimensionsOrUndefined(width, height);
    }
    offset += length;
  }
  return undefined;
}

function webpDimensions(bytes: Buffer): { width: number; height: number } | undefined {
  if (
    bytes.byteLength < 30 ||
    !bytes.subarray(0, 4).equals(Buffer.from("RIFF")) ||
    !bytes.subarray(8, 12).equals(Buffer.from("WEBP"))
  ) {
    return undefined;
  }
  const chunk = bytes.subarray(12, 16).toString("ascii");
  if (chunk === "VP8X" && bytes.byteLength >= 30) {
    return dimensionsOrUndefined(1 + readUInt24LE(bytes, 24), 1 + readUInt24LE(bytes, 27));
  }
  if (chunk === "VP8 " && bytes.byteLength >= 30) {
    return dimensionsOrUndefined(bytes.readUInt16LE(26) & 0x3fff, bytes.readUInt16LE(28) & 0x3fff);
  }
  if (chunk === "VP8L" && bytes.byteLength >= 25 && bytes[20] === 0x2f) {
    const b0 = bytes[21]!;
    const b1 = bytes[22]!;
    const b2 = bytes[23]!;
    const b3 = bytes[24]!;
    return dimensionsOrUndefined(
      1 + (((b1 & 0x3f) << 8) | b0),
      1 + ((b3 << 6) | (b2 << 2) | ((b1 & 0xc0) >> 6)),
    );
  }
  return undefined;
}

function readUInt24LE(bytes: Buffer, offset: number): number {
  return bytes[offset]! | (bytes[offset + 1]! << 8) | (bytes[offset + 2]! << 16);
}

function dimensionsOrUndefined(
  width: number,
  height: number,
): { width: number; height: number } | undefined {
  return width > 0 && height > 0 ? { width, height } : undefined;
}

function definedChecksum(input: Record<string, unknown>): Record<string, string> | undefined {
  const entries = Object.entries(input).flatMap(([key, value]) => {
    const normalized = normalizeOptionalProviderString(value);
    return normalized ? [[key, normalized]] : [];
  });
  return entries.length > 0 ? Object.fromEntries(entries) : undefined;
}

const COMMON_TEXT_BASENAMES = new Set([
  ".dockerignore",
  ".editorconfig",
  ".env",
  ".eslintignore",
  ".eslintrc",
  ".gitattributes",
  ".gitignore",
  ".npmignore",
  ".npmrc",
  ".prettierrc",
  ".yarnrc",
  "changelog",
  "containerfile",
  "copying",
  "dockerfile",
  "license",
  "licence",
  "makefile",
  "notice",
  "readme",
]);

function isTextual(contentType: string | undefined, key: string): boolean {
  const lowerType = contentType?.toLowerCase() ?? "";
  if (lowerType.startsWith("text/")) {
    return true;
  }
  if (
    /(json|xml|csv|yaml|toml|log|javascript|typescript|shell|x-sh|sql|properties)/u.test(lowerType)
  ) {
    return true;
  }
  if (/\.(txt|json|csv|log|mdx?|xml|ya?ml|toml|ini|cfg|conf|properties|env|sh|sql)$/iu.test(key)) {
    return true;
  }
  const lowerBasename = key.slice(key.lastIndexOf("/") + 1).toLowerCase();
  return COMMON_TEXT_BASENAMES.has(lowerBasename);
}

function textualPreviewKind(
  contentType: string | undefined,
  key: string,
): Extract<PreviewResult["kind"], "text" | "json" | "csv" | "log"> {
  const lowerType = contentType?.toLowerCase() ?? "";
  const lowerKey = key.toLowerCase();
  if (lowerType.includes("json") || lowerKey.endsWith(".json")) {
    return "json";
  }
  if (lowerType.includes("csv") || lowerKey.endsWith(".csv")) {
    return "csv";
  }
  if (lowerType.includes("log") || lowerKey.endsWith(".log")) {
    return "log";
  }
  return "text";
}
