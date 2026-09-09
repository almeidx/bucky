import type { ConnectionId } from "../../shared/types.js";
import { type AdapterCopyInput, normalizeAdapterCopyInput } from "./s3AdapterMutationInputs.js";
import type { S3ClientBundle } from "./s3ClientFactory.js";
import { clientSideCopyObject } from "./s3ClientSideCopyOperations.js";
import { copyObjectTaggingDirective, providerCapabilitiesForClient } from "./s3CopyCapabilities.js";
import { encodeCopySource } from "./s3CopyEncoding.js";
import { sendCopyObjectWithTaggingFallback } from "./s3CopyFallback.js";
import {
  isUnsupportedProviderOperationError,
  isUnsupportedServerSideCopyError,
} from "./s3CopyProviderErrors.js";
import type { CopyObjectClients, CopyObjectResult } from "./s3CopyOperationTypes.js";
import { loadMultipartCopySourceMetadata } from "./s3MultipartCopySourceMetadata.js";
import { multipartCopyObject } from "./s3MultipartCopyOperations.js";

export interface S3ObjectCopyHost {
  bundle(connectionId: ConnectionId, bucket?: string): Promise<S3ClientBundle>;
  runSdk<T>(connectionId: ConnectionId, fn: () => Promise<T>): Promise<T>;
  multipartCopyThresholdBytes: number;
}

export async function copyObjectOperation(
  host: S3ObjectCopyHost,
  input: AdapterCopyInput,
): Promise<CopyObjectResult> {
  const normalized = normalizeAdapterCopyInput(input);
  const { client: destinationClient, connection } = await host.bundle(
    normalized.connectionId,
    normalized.destinationBucket,
  );
  const capabilities = await providerCapabilitiesForClient(connection, destinationClient);
  const runSdk = <T>(fn: () => Promise<T>) => host.runSdk(normalized.connectionId, fn);
  const options = { abortSignal: normalized.abortSignal, capabilities, runSdk };
  const getClients = async (): Promise<CopyObjectClients> => {
    const { client: sourceClient } =
      normalized.sourceBucket === normalized.destinationBucket
        ? { client: destinationClient }
        : await host.bundle(normalized.connectionId, normalized.sourceBucket);
    return { sourceClient, destinationClient };
  };
  if (!capabilities.serverSideCopy || !capabilities.singleCopyObject) {
    return clientSideCopyObject(await getClients(), normalized, options);
  }
  const needsSourceMetadata =
    normalized.captureSourceIdentity || (normalized.size ?? 0) > host.multipartCopyThresholdBytes;
  const source = needsSourceMetadata
    ? await loadMultipartCopySourceMetadata(await getClients(), normalized, options)
    : undefined;
  // A listing is only a hint. The HEAD length controls both the copy strategy and
  // all multipart ranges, including objects that shrank below the threshold.
  if (source && source.identity.size > host.multipartCopyThresholdBytes) {
    const clients = await getClients();
    if (!capabilities.conditionalMultipartCopy) {
      return clientSideCopyObject(clients, normalized, options);
    }
    try {
      await multipartCopyObject(clients, normalized, source, options);
      return { sourceIdentity: source.identity };
    } catch (error) {
      if (!isUnsupportedServerSideCopyError(error) && !isUnsupportedProviderOperationError(error)) {
        throw error;
      }
      // The fallback reads one complete response and returns that response's
      // identity, never the identity of the abandoned multipart source.
      return clientSideCopyObject(clients, normalized, options);
    }
  }
  let result: CopyObjectResult = { sourceIdentity: source?.identity };
  await sendCopyObjectWithTaggingFallback({
    client: destinationClient,
    input: {
      Bucket: normalized.destinationBucket,
      Key: normalized.destinationKey,
      CopySource: encodeCopySource(
        normalized.sourceBucket,
        normalized.sourceKey,
        source?.identity.versionId,
      ),
      ...(source ? { CopySourceIfMatch: source.identity.etag } : {}),
      MetadataDirective: "COPY",
      ...copyObjectTaggingDirective(capabilities),
    },
    abortSignal: normalized.abortSignal,
    runSdk,
    onUnsupportedTaggingDirective: capabilities.copyObjectTaggingFallback
      ? async () => {
          result = await clientSideCopyObject(await getClients(), normalized, options);
        }
      : undefined,
  });
  return result;
}
