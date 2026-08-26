import type { ConnectionId, DeleteObjectOutcome, OperationDetail } from "../../shared/types.js";
import { normalizeError } from "../errors/errors.js";
import type { S3Adapter } from "../s3/s3Adapter.js";

export interface DeleteBatchHost {
  runLimited<T>(connectionId: ConnectionId, fn: () => Promise<T>): Promise<T>;
  adapter: Pick<S3Adapter, "deleteObjects">;
}

export interface DeleteBatchOptions {
  batch: string[];
  bucket: string;
  connectionId: ConnectionId;
  signal: AbortSignal;
}

export async function deleteBatchDetails(
  host: DeleteBatchHost,
  { batch, bucket, connectionId, signal }: DeleteBatchOptions,
): Promise<OperationDetail[]> {
  try {
    const outcomes =
      (await host.runLimited(connectionId, async () =>
        host.adapter.deleteObjects(connectionId, bucket, batch, {
          abortSignal: signal,
        }),
      )) ?? successfulDeleteOutcomes(batch);
    return outcomes.map(deleteOutcomeDetail);
  } catch (error) {
    const normalized = normalizeError(error, "delete");
    return batch.map((key) =>
      signal.aborted
        ? {
            key,
            status: "canceled" as const,
            message: "Canceled before delete batch finished.",
          }
        : {
            key,
            status: "failed" as const,
            message: normalized.message,
            error: normalized,
          },
    );
  }
}

export function successfulDeleteOutcomes(keys: string[]): DeleteObjectOutcome[] {
  return keys.map((key) => ({
    key,
    status: "succeeded",
    message: "Delete request completed.",
  }));
}

function deleteOutcomeDetail(outcome: DeleteObjectOutcome): OperationDetail {
  return {
    key: outcome.key,
    status: outcome.status,
    message: outcome.message,
    error: outcome.error,
  };
}
