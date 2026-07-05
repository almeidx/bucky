import { markSuccessfulOperation } from "./s3AdapterConnectionState.js";
import { createConnectionStateHost } from "./s3AdapterConnectionHost.js";
import type { S3AdapterHostContext } from "./s3AdapterHostContext.js";
import type { S3BucketOperationsHost } from "./s3BucketOperations.js";
import type { S3PrefixListingHost } from "./s3PrefixListingOperations.js";

export function createBucketOperationsHost(ctx: S3AdapterHostContext): S3BucketOperationsHost {
  return {
    bundle: ctx.bundle,
    runSdk: ctx.runSdk,
    addDiagnostic: (entry) => {
      ctx.logger.addDiagnostic(entry);
    },
  };
}

export function createPrefixListingHost(ctx: S3AdapterHostContext): S3PrefixListingHost {
  return {
    bundle: ctx.bundle,
    runSdk: ctx.runSdk,
    addDiagnostic: (entry) => {
      ctx.logger.addDiagnostic(entry);
    },
    markSuccessfulOperation: (connection, message) =>
      markSuccessfulOperation(createConnectionStateHost(ctx), connection, message),
  };
}
