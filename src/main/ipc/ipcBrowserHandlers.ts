import { ipcMain } from "electron";
import type { NormalizedIpcResult, RendererSnapshot } from "../../shared/types.js";
import { normalizeError } from "../errors/errors.js";
import type { S3Adapter } from "../s3/s3Adapter.js";
import {
  normalizeBucketName,
  normalizeConnectionId,
  normalizeCreateObjectRequest,
  normalizeFolderSizeInput,
  normalizeListPrefixInput,
  normalizePresignRequest,
  normalizePreviewRequest,
  normalizeRequiredObjectKey,
  normalizeRequiredPath,
  normalizeRequiredRequestId,
} from "./ipcBrowserInputs.js";
import { normalizeRequiredString } from "../normalization.js";

export interface BrowserIpcHost {
  s3: Pick<
    S3Adapter,
    | "bucketVersioning"
    | "deleteBucket"
    | "directJump"
    | "headObject"
    | "listBuckets"
    | "listPrefix"
    | "calculateFolderSize"
    | "createObject"
    | "presign"
    | "preview"
    | "rememberBucketRegion"
  >;
  broadcast(): Promise<void>;
  snapshot(): Promise<RendererSnapshot>;
}

export function registerBrowserIpc(host: BrowserIpcHost): void {
  const prefixListRequests = createIpcCancellableRequestRegistry();
  const previewRequests = createIpcCancellableRequestRegistry();

  ipcMain.handle("bucket:list", (_event, id: unknown) => {
    const connectionId = normalizeConnectionId(id);
    return normalizedIpcResult("list buckets", () => host.s3.listBuckets(connectionId));
  });
  ipcMain.handle("bucket:delete", (_event, connectionId: unknown, bucket: unknown) => {
    const normalizedConnectionId = normalizeConnectionId(connectionId);
    const normalizedBucket = normalizeBucketName(bucket);
    return normalizedIpcResult("delete bucket", () =>
      host.s3.deleteBucket(normalizedConnectionId, normalizedBucket),
    );
  });
  ipcMain.handle(
    "bucket:remember-region",
    async (_event, connectionId: unknown, bucket: unknown, region: unknown) => {
      await host.s3.rememberBucketRegion(
        normalizeConnectionId(connectionId),
        normalizeBucketName(bucket),
        normalizeRequiredString(region, "Region"),
      );
      await host.broadcast();
      return host.snapshot();
    },
  );
  ipcMain.handle("bucket:versioning", async (_event, connectionId: unknown, bucket: unknown) =>
    host.s3.bucketVersioning(normalizeConnectionId(connectionId), normalizeBucketName(bucket)),
  );
  ipcMain.handle("prefix:list", (_event, input: unknown) => {
    const normalizedInput = normalizeListPrefixInput(input);
    return normalizedIpcResult("list prefix", async () => {
      const request = prefixListRequests.start(normalizedInput.requestId);
      try {
        return await host.s3.listPrefix(normalizedInput, { abortSignal: request.abortSignal });
      } finally {
        request.complete();
      }
    });
  });
  ipcMain.handle("prefix:list:cancel", async (_event, requestId: unknown) => {
    prefixListRequests.cancel(normalizeRequiredRequestId(requestId));
  });
  ipcMain.handle("prefix:size", (_event, input: unknown) => {
    const normalizedInput = normalizeFolderSizeInput(input);
    return normalizedIpcResult("calculate folder size", () =>
      host.s3.calculateFolderSize(normalizedInput),
    );
  });
  ipcMain.handle("object:create", (_event, input: unknown) => {
    const normalizedInput = normalizeCreateObjectRequest(input);
    return normalizedIpcResult("create object", () => host.s3.createObject(normalizedInput));
  });
  ipcMain.handle(
    "path:jump",
    async (_event, connectionId: unknown, bucket: unknown, path: unknown) =>
      host.s3.directJump(
        normalizeConnectionId(connectionId),
        normalizeBucketName(bucket),
        normalizeRequiredPath(path),
      ),
  );
  ipcMain.handle(
    "object:head",
    async (_event, connectionId: unknown, bucket: unknown, key: unknown, includeTags?: unknown) =>
      host.s3.headObject(
        normalizeConnectionId(connectionId),
        normalizeBucketName(bucket),
        normalizeRequiredObjectKey(key),
        includeTags === true,
      ),
  );
  ipcMain.handle("object:preview", async (_event, request: unknown) => {
    const normalizedRequest = normalizePreviewRequest(request);
    const trackedRequest = previewRequests.start(normalizedRequest.requestId);
    try {
      return await host.s3.preview(normalizedRequest, { abortSignal: trackedRequest.abortSignal });
    } finally {
      trackedRequest.complete();
    }
  });
  ipcMain.handle("object:preview:cancel", async (_event, requestId: unknown) => {
    previewRequests.cancel(normalizeRequiredRequestId(requestId));
  });
  ipcMain.handle("object:presign", async (_event, request) =>
    host.s3.presign(normalizePresignRequest(request)),
  );
}

async function normalizedIpcResult<T>(
  operation: string,
  action: () => Promise<T>,
): Promise<NormalizedIpcResult<T>> {
  try {
    return { ok: true, value: await action() };
  } catch (error) {
    return { ok: false, error: normalizeError(error, operation) };
  }
}

export interface TrackedIpcCancellableRequest {
  readonly abortSignal: AbortSignal | undefined;
  complete(): void;
}

export interface IpcCancellableRequestRegistry {
  start(requestId: string | undefined): TrackedIpcCancellableRequest;
  cancel(requestId: string): void;
}

function createIpcCancellableRequestRegistry(): IpcCancellableRequestRegistry {
  const controllers = new Map<string, AbortController>();

  return {
    start(requestId) {
      if (!requestId) {
        return {
          abortSignal: undefined,
          complete: () => undefined,
        };
      }

      const controller = new AbortController();
      controllers.set(requestId, controller);
      return {
        abortSignal: controller.signal,
        complete: () => {
          if (controllers.get(requestId) === controller) {
            controllers.delete(requestId);
          }
        },
      };
    },
    cancel(requestId) {
      controllers.get(requestId)?.abort();
      controllers.delete(requestId);
    },
  };
}
