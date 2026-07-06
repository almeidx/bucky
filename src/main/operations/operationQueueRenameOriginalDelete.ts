import type { ConnectionId, DeleteObjectOutcome } from "../../shared/types.js";
import { successfulDeleteOutcomes } from "./operationQueueDeleteRunner.js";
import type { RenameItemRunnerHost } from "./operationQueueRenameItemRunner.js";

export async function deleteOriginalAfterRename(input: {
  host: RenameItemRunnerHost;
  connectionId: ConnectionId;
  bucket: string;
  key: string;
  signal: AbortSignal;
}): Promise<DeleteObjectOutcome> {
  const { host, connectionId, bucket, key, signal } = input;
  const outcomes =
    (await host.adapter.deleteObjects(connectionId, bucket, [key], {
      abortSignal: signal,
    })) ?? successfulDeleteOutcomes([key]);
  return (
    outcomes[0] ?? {
      key,
      status: "succeeded",
      message: "Deleted current version.",
    }
  );
}
