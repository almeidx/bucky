import type { TransferLocalActionKind } from "./transferDrawerTransferItemModel.js";
import type { TransferDrawerTransferActions } from "./transferDrawerTypes.js";

type TransferLocalActionHandlers = Pick<
  TransferDrawerTransferActions,
  "onCopyPath" | "onOpen" | "onReveal"
>;

export function handleTransferLocalAction(
  kind: TransferLocalActionKind,
  destination: string,
  actions: TransferLocalActionHandlers,
): void {
  switch (kind) {
    case "copy":
      actions.onCopyPath(destination);
      return;
    case "open":
      actions.onOpen(destination);
      return;
    case "reveal":
      actions.onReveal(destination);
      return;
  }
}
