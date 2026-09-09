import {
  GetObjectTaggingCommand,
  HeadObjectCommand,
  type HeadObjectCommandOutput,
} from "@aws-sdk/client-s3";
import type {
  CopiedSourceIdentity,
  CopyObjectClients,
  CopyObjectIdentity,
  MultipartCopyOptions,
} from "./s3CopyOperationTypes.js";
import { normalizeOptionalTrimmedString } from "../normalization.js";
import { providerString, providerTagSet, type NormalizedProviderTag } from "./s3ProviderValues.js";

export interface MultipartCopySourceMetadata {
  head: HeadObjectCommandOutput;
  identity: CopiedSourceIdentity;
  tags: NormalizedProviderTag[];
}

export function copiedSourceIdentity(source: {
  ETag?: unknown;
  ContentLength?: unknown;
  VersionId?: unknown;
}): CopiedSourceIdentity | undefined {
  const etag = normalizeOptionalTrimmedString(source.ETag);
  const size = source.ContentLength;
  if (
    !etag ||
    etag === "*" ||
    /[\r\n,]/u.test(etag) ||
    typeof size !== "number" ||
    !Number.isSafeInteger(size) ||
    size < 0
  ) {
    return undefined;
  }
  const versionId = providerString(source.VersionId);
  if (source.VersionId !== undefined && !versionId?.trim()) {
    return undefined;
  }
  return { etag, size, ...(versionId ? { versionId } : {}) };
}

export async function loadMultipartCopySourceMetadata(
  clients: CopyObjectClients,
  input: CopyObjectIdentity,
  options: MultipartCopyOptions,
): Promise<MultipartCopySourceMetadata> {
  const head = await options.runSdk(() =>
    clients.sourceClient.send(
      new HeadObjectCommand({ Bucket: input.sourceBucket, Key: input.sourceKey }),
      { abortSignal: options.abortSignal },
    ),
  );
  const identity = copiedSourceIdentity(head);
  if (!identity) {
    throw new Error("Provider did not return a valid source size and ETag; original was retained.");
  }
  const tags = options.capabilities.objectTagging
    ? await options
        .runSdk(() =>
          clients.sourceClient.send(
            new GetObjectTaggingCommand({
              Bucket: input.sourceBucket,
              Key: input.sourceKey,
              ...(identity.versionId ? { VersionId: identity.versionId } : {}),
            }),
            { abortSignal: options.abortSignal },
          ),
        )
        .then((response) => providerTagSet(response.TagSet))
        .catch(() => [])
    : [];
  return { head, identity, tags };
}
