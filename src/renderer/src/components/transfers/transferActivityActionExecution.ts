import type { ObjectPageUpdater } from "../../state/objectPageStore.js";
import {
  transferActivityActionFailedObjectPage,
  type TransferActivityActionLabel,
} from "./transferActivityActionState.js";

interface TransferActivityActionRunOptions {
  action: () => Promise<unknown>;
  label: TransferActivityActionLabel;
  setObjectPage(update: ObjectPageUpdater): void;
}

export async function runTransferActivityAction({
  action,
  label,
  setObjectPage,
}: TransferActivityActionRunOptions): Promise<void> {
  try {
    await action();
  } catch (error) {
    setObjectPage((current) => transferActivityActionFailedObjectPage(current, label, error));
  }
}
