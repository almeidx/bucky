import type { ConnectionId } from "../../shared/types.js";
import { normalizeAdapterCopyInput, type AdapterCopyInput } from "./s3AdapterInputs.js";
import type { S3ClientBundle } from "./s3ClientFactory.js";
import {
  clientSideCopyObject,
  copyObjectTaggingDirective,
  encodeCopySource,
  isUnsupportedProviderOperationError,
  isUnsupportedServerSideCopyError,
  multipartCopyObject,
  providerCapabilitiesFor,
  sendCopyObjectWithTaggingFallback,
} from "./s3CopyOperations.js";

export interface S3ObjectCopyHost {
  bundle(connectionId: ConnectionId, bucket?: string): Promise<S3ClientBundle>;
  runSdk<T>(connectionId: ConnectionId, fn: () => Promise<T>): Promise<T>;
  multipartCopyThresholdBytes: number;
}

export async function copyObjectOperation(
  host: S3ObjectCopyHost,
  input: AdapterCopyInput,
): Promise<void> {
  const normalized = normalizeAdapterCopyInput(input);
  const { client: destinationClient, connection } = await host.bundle(
    normalized.connectionId,
    normalized.destinationBucket,
  );
  const capabilities = providerCapabilitiesFor(connection);
  const runSdk = <T>(fn: () => Promise<T>) => host.runSdk(normalized.connectionId, fn);
  if (!capabilities.serverSideCopy || !capabilities.singleCopyObject) {
    const { client: sourceClient } =
      normalized.sourceBucket === normalized.destinationBucket
        ? { client: destinationClient }
        : await host.bundle(normalized.connectionId, normalized.sourceBucket);
    await clientSideCopyObject({ sourceClient, destinationClient }, normalized, {
      abortSignal: normalized.abortSignal,
      runSdk,
    });
    return;
  }
  if ((normalized.size ?? 0) > host.multipartCopyThresholdBytes) {
    const { client: sourceClient } =
      normalized.sourceBucket === normalized.destinationBucket
        ? { client: destinationClient }
        : await host.bundle(normalized.connectionId, normalized.sourceBucket);
    try {
      await multipartCopyObject({ sourceClient, destinationClient }, normalized, normalized.size!, {
        abortSignal: normalized.abortSignal,
        capabilities,
        runSdk,
      });
    } catch (error) {
      if (!isUnsupportedServerSideCopyError(error) && !isUnsupportedProviderOperationError(error)) {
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
              : await host.bundle(normalized.connectionId, normalized.sourceBucket);
          await clientSideCopyObject({ sourceClient, destinationClient }, normalized, {
            abortSignal: normalized.abortSignal,
            runSdk,
          });
        }
      : undefined,
  });
}
