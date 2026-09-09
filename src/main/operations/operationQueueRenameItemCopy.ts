import type {
  ConnectionId,
  DeleteObjectOutcome,
  RenamePlan,
  RenamePlanItem,
} from "../../shared/types.js";
import type { RenameItemRunnerHost } from "./operationQueueRenameItemRunner.js";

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
    const result = await host.adapter.copyObject({
      connectionId,
      sourceBucket: plan.sourceBucket,
      sourceKey: item.sourceKey,
      destinationBucket: plan.destinationBucket,
      destinationKey: item.destinationKey,
      ...(item.size === undefined ? {} : { size: item.size }),
      ...(item.deleteOriginalAfterCopy ? { captureSourceIdentity: true } : {}),
      abortSignal: signal,
    });
    state.copiedDestination = true;
    if (item.deleteOriginalAfterCopy) {
      if (signal.aborted) {
        state.canceledAfterCopy = true;
        return;
      }
      if (!result?.sourceIdentity) {
        throw new Error("The copy did not identify its source revision; original was retained.");
      }
      state.deleteOutcome = await host.adapter.deleteCopiedSource(
        connectionId,
        plan.sourceBucket,
        item.sourceKey,
        result.sourceIdentity,
        { abortSignal: signal },
      );
    }
  });
}
