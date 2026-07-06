import {
  GetObjectTaggingCommand,
  HeadObjectCommand,
  type HeadObjectCommandOutput,
} from "@aws-sdk/client-s3";
import type {
  CopyObjectClients,
  CopyObjectIdentity,
  MultipartCopyOptions,
} from "./s3CopyOperationTypes.js";
import { providerTagSet, type NormalizedProviderTag } from "./s3ProviderValues.js";

export interface MultipartCopySourceMetadata {
  head: HeadObjectCommandOutput;
  tags: NormalizedProviderTag[];
}

export async function loadMultipartCopySourceMetadata(
  clients: CopyObjectClients,
  input: CopyObjectIdentity,
  options: MultipartCopyOptions,
): Promise<MultipartCopySourceMetadata> {
  const runSdk = options.runSdk;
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
  return { head, tags };
}
