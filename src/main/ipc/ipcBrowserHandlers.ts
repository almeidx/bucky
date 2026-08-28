import { ipcMain } from "electron";
import { NORMALIZED_IPC_ERROR_PREFIX } from "../../shared/constants.js";
import type { RendererSnapshot } from "../../shared/types.js";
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

  ipcMain.handle("bucket:list", async (_event, id: unknown) => {
    try {
      return await host.s3.listBuckets(normalizeConnectionId(id));
    } catch (error) {
      throwNormalizedIpcError(error, "list buckets");
    }
  });
  ipcMain.handle("bucket:delete", async (_event, connectionId: unknown, bucket: unknown) => {
    try {
      await host.s3.deleteBucket(normalizeConnectionId(connectionId), normalizeBucketName(bucket));
    } catch (error) {
      throwNormalizedIpcError(error, "delete bucket");
    }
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
  ipcMain.handle("prefix:list", async (_event, input: unknown) => {
    const normalizedInput = normalizeListPrefixInput(input);
    const request = prefixListRequests.start(normalizedInput.requestId);
    try {
      return await host.s3.listPrefix(normalizedInput, { abortSignal: request.abortSignal });
    } catch (error) {
      throwNormalizedIpcError(error, "list prefix");
    } finally {
      request.complete();
    }
  });
  ipcMain.handle("prefix:list:cancel", async (_event, requestId: unknown) => {
    prefixListRequests.cancel(normalizeRequiredRequestId(requestId));
  });
  ipcMain.handle("prefix:size", async (_event, input: unknown) => {
    try {
      return await host.s3.calculateFolderSize(normalizeFolderSizeInput(input));
    } catch (error) {
      throwNormalizedIpcError(error, "calculate folder size");
    }
  });
  ipcMain.handle("object:create", async (_event, input: unknown) => {
    try {
      return await host.s3.createObject(normalizeCreateObjectRequest(input));
    } catch (error) {
      throwNormalizedIpcError(error, "create object");
    }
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

function throwNormalizedIpcError(error: unknown, operation: string): never {
  throw new Error(
    `${NORMALIZED_IPC_ERROR_PREFIX}${JSON.stringify(normalizeError(error, operation))}`,
  );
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
