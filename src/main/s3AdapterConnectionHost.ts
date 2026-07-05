import type { S3AdapterConnectionStateHost } from "./s3AdapterConnectionState.js";
import type { S3AdapterHostContext } from "./s3AdapterHostContext.js";

export function createConnectionStateHost(ctx: S3AdapterHostContext): S3AdapterConnectionStateHost {
  return {
    configStore: ctx.configStore,
    logger: ctx.logger,
    bundle: (connectionId) => ctx.bundle(connectionId),
    listBuckets: ctx.listBuckets,
  };
}
