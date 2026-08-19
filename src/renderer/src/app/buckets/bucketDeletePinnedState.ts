import type { RendererSnapshot, UpdateConnectionInput } from "../../../../shared/types.js";
import type { ConnectionDialogSource } from "../../state/dialogSources.js";

export function pinnedBucketRemovalRequest(
  snapshot: RendererSnapshot | undefined,
  source: ConnectionDialogSource,
  bucketName: string,
): UpdateConnectionInput | undefined {
  const connection = snapshot?.config.connections.find((item) => item.id === source.connectionId);
  if (!connection) {
    return undefined;
  }
  return {
    id: connection.id,
    pinnedBuckets: removePinnedBucketName(connection.pinnedBuckets, bucketName),
  };
}

export function deletedBucketPinRemovalRequest(
  snapshot: RendererSnapshot | undefined,
  source: ConnectionDialogSource,
  bucketName: string,
): UpdateConnectionInput | undefined {
  const connection = snapshot?.config.connections.find((item) => item.id === source.connectionId);
  if (!connection?.pinnedBuckets.includes(bucketName)) {
    return undefined;
  }
  return {
    id: connection.id,
    pinnedBuckets: removePinnedBucketName(connection.pinnedBuckets, bucketName),
  };
}

export function removePinnedBucketName(pinnedBuckets: string[], bucketName: string): string[] {
  return pinnedBuckets.filter((item) => item !== bucketName);
}
