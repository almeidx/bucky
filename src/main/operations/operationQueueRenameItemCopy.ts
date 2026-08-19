import {
  type ConnectionId,
  type DeleteObjectOutcome,
  type RenamePlan,
  type RenamePlanItem,
} from "../../shared/types.js";
import { successfulDeleteOutcomes } from "./operationQueueDeleteRunner.js";
import { type RenameItemRunnerHost } from "./operationQueueRenameItemRunner.js";

export interface RenameItemCopyState {
  canceledAfterCopy: boolean;
  copiedDestination: boolean;
  deleteOutcome?: DeleteObjectOutcome;
}

export function createRenameItemCopyState(): RenameItemCopyState {
  return {
    canceledAfterCopy: false,
    copiedDestination: false,
  };
}

export async function copyRenameItemDestination(input: {
  host: RenameItemRunnerHost;
  connectionId: ConnectionId;
  plan: RenamePlan;
  item: RenamePlanItem;
  signal: AbortSignal;
  state: RenameItemCopyState;
}): Promise<void> {
  const { host, connectionId, plan, item, signal, state } = input;
  await host.runLimited(connectionId, async () => {
    await host.adapter.copyObject({
      connectionId,
      sourceBucket: plan.sourceBucket,
      sourceKey: item.sourceKey,
      destinationBucket: plan.destinationBucket,
      destinationKey: item.destinationKey,
      ...(item.size === undefined ? {} : { size: item.size }),
      abortSignal: signal,
    });
    state.copiedDestination = true;
    if (item.deleteOriginalAfterCopy) {
      if (signal.aborted) {
        state.canceledAfterCopy = true;
        return;
      }
      state.deleteOutcome = await deleteOriginalAfterRename({
        bucket: plan.sourceBucket,
        connectionId,
        host,
        key: item.sourceKey,
        signal,
      });
    }
  });
}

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
