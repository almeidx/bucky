import { X } from "lucide-react";
import type { ReactElement } from "react";
import type { TransferItem } from "../../../../shared/types.js";
import { AppButton } from "../ui/AppButton.js";
import { buildTransferItemModel } from "./transferDrawerTransferItemModel.js";
import type { TransferDrawerTransferActions } from "./transferDrawerTypes.js";
import { handleTransferLocalAction } from "./transferListItemActions.js";

interface TransferListItemProps extends TransferDrawerTransferActions {
  transfer: TransferItem;
}

export function TransferListItem({
  transfer,
  onCancel,
  onCopyPath,
  onOpen,
  onReveal,
  onRetry,
}: TransferListItemProps): ReactElement {
  const model = buildTransferItemModel(transfer);
  return (
    <div className="transfer-item">
      <span className={model.statusDotClassName} />
      <span className="transfer-summary">
        <strong>{model.keyLabel}</strong>
        <small>{model.summary}</small>
      </span>
      {model.cancelAction && (
        <AppButton aria-label={model.cancelAction.ariaLabel} onClick={() => onCancel(transfer.id)}>
          <X />
        </AppButton>
      )}
      {model.localActions.map((action) => (
        <AppButton
          aria-label={action.ariaLabel}
          key={action.kind}
          onClick={() =>
            handleTransferLocalAction(action.kind, action.destination, {
              onCopyPath,
              onOpen,
              onReveal,
            })
          }
        >
          {action.label}
        </AppButton>
      ))}
      {model.retryAction && (
        <AppButton aria-label={model.retryAction.ariaLabel} onClick={() => onRetry(transfer.id)}>
          Retry
        </AppButton>
      )}
    </div>
  );
}
