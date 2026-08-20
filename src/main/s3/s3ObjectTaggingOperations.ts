import {
  DeleteObjectTaggingCommand,
  GetObjectTaggingCommand,
  PutObjectTaggingCommand,
  type Tag,
} from "@aws-sdk/client-s3";
import { validateObjectTags } from "../../shared/modelMetadata.js";
import type { ConnectionId } from "../../shared/types.js";
import {
  type S3OperationOptions,
  normalizeAdapterObjectIdentity,
} from "./s3AdapterIdentityInputs.js";
import { ensureObjectTaggingSupported } from "./s3CopyCapabilities.js";
import type { S3ObjectMetadataHost } from "./s3ObjectMetadataHost.js";
import { providerTagSet } from "./s3ProviderValues.js";

export async function getTagsOperation(
  host: S3ObjectMetadataHost,
  connectionId: ConnectionId,
  bucket: string,
  key: string,
  options: S3OperationOptions = {},
): Promise<Record<string, string>> {
  const identity = normalizeAdapterObjectIdentity({ connectionId, bucket, key });
  const { client, connection } = await host.bundle(identity.connectionId, identity.bucket);
  ensureObjectTaggingSupported(connection);
  const response = await host.runSdk(identity.connectionId, () =>
    client.send(new GetObjectTaggingCommand({ Bucket: identity.bucket, Key: identity.key }), {
      abortSignal: options.abortSignal,
    }),
  );
  return Object.fromEntries(providerTagSet(response.TagSet).map((tag) => [tag.Key, tag.Value]));
}

export async function putTagsOperation(
  host: S3ObjectMetadataHost,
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
  const { client, connection } = await host.bundle(identity.connectionId, identity.bucket);
  ensureObjectTaggingSupported(connection);
  const tagSet: Tag[] = Object.entries(tags).map(([Key, Value]) => ({ Key, Value }));
  if (tagSet.length > 0) {
    await host.runSdk(identity.connectionId, () =>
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
    await host.runSdk(identity.connectionId, () =>
      client.send(new DeleteObjectTaggingCommand({ Bucket: identity.bucket, Key: identity.key }), {
        abortSignal: options.abortSignal,
      }),
    );
  }
}
