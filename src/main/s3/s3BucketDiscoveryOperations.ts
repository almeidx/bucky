import { HeadBucketCommand, ListBucketsCommand, ListObjectsV2Command } from "@aws-sdk/client-s3";
import type { BucketSummary, ConnectionId } from "../../shared/types.js";
import { normalizeError } from "../errors/errors.js";
import type { S3BucketOperationsHost } from "./s3BucketOperations.js";
import { normalizeAdapterConnectionId } from "./s3AdapterIdentityInputs.js";
import { dateToIsoString, providerString } from "./s3ProviderValues.js";

export async function listBucketsOperation(
  host: S3BucketOperationsHost,
  connectionId: ConnectionId,
): Promise<BucketSummary[]> {
  const normalizedConnectionId = normalizeAdapterConnectionId(connectionId);
  const { client, connection } = await host.bundle(normalizedConnectionId);
  const response = await host
    .runSdk(normalizedConnectionId, () => client.send(new ListBucketsCommand({})))
    .catch((error: unknown) => {
      const normalized = normalizeError(error, "list buckets");
      if (connection.pinnedBuckets.length > 0 && normalized.category === "access-denied") {
        host.addDiagnostic({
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
      status: "unverified" as const,
      creationDate: dateToIsoString(bucket.CreationDate),
      manuallyPinned: false,
    })).filter((bucket) => bucket.name.length > 0) ?? [];
  const pinned = await Promise.all(
    connection.pinnedBuckets
      .filter((bucket) => !discovered.some((candidate) => candidate.name === bucket))
      .map(async (bucket) => ({
        name: bucket,
        status: await validatePinnedBucket(host, normalizedConnectionId, bucket),
        manuallyPinned: true,
      })),
  );
  return [...discovered, ...pinned];
}

export async function validatePinnedBucket(
  host: S3BucketOperationsHost,
  connectionId: ConnectionId,
  bucket: string,
): Promise<"verified" | "unverified"> {
  const { client } = await host.bundle(connectionId, bucket);
  try {
    await host.runSdk(connectionId, () => client.send(new HeadBucketCommand({ Bucket: bucket })));
    return "verified";
  } catch {
    try {
      await host.runSdk(connectionId, () =>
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
