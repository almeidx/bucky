import { toast } from "sonner";
import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import {
  transferActivityActionFailedObjectPage,
  transferActivityActionFailedStatus,
  type TransferActivityActionLabel,
} from "./transferActivityActionState.js";

export interface TransferActivityActionRuntime {
  onPendingActionsChange?(pendingActionKeys: ReadonlySet<string>): void;
  pendingActionKeys: Set<string>;
}

interface TransferActivityActionRunOptions {
  action: () => Promise<unknown>;
  actionKey: string;
  failureLabel?: string;
  failureSurface: "object-page" | "toast";
  label: TransferActivityActionLabel;
  runtime: TransferActivityActionRuntime;
  setObjectPage(update: ObjectPageUpdater): void;
  successMessage?: string;
}

export async function runTransferActivityAction({
  action,
  actionKey,
  failureLabel,
  failureSurface,
  label,
  runtime,
  setObjectPage,
  successMessage,
}: TransferActivityActionRunOptions): Promise<void> {
  if (runtime.pendingActionKeys.has(actionKey)) {
    return;
  }

  runtime.pendingActionKeys.add(actionKey);
  notifyPendingActions(runtime);
  try {
    await action();
    if (successMessage) {
      toast.success(successMessage);
    }
  } catch (error) {
    const status = transferActivityActionFailedStatus(failureLabel ?? label, error);
    if (failureSurface === "toast") {
      toast.error(status);
    } else {
      setObjectPage((current) => transferActivityActionFailedObjectPage(current, label, error));
    }
  } finally {
    runtime.pendingActionKeys.delete(actionKey);
    notifyPendingActions(runtime);
  }
}

function notifyPendingActions(runtime: TransferActivityActionRuntime): void {
  runtime.onPendingActionsChange?.(new Set(runtime.pendingActionKeys));
}
