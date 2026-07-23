/* oxlint-disable jsx-a11y/prefer-tag-over-role -- shadcn ItemGroup is a role=list div, so composed Item children need role=listitem rather than invalid li children. */
import { X } from "lucide-react";
import type { ReactElement } from "react";
import type { TransferItem } from "../../../../shared/types.js";
import { Button } from "../ui/button.js";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from "../ui/item.js";
import { Progress } from "../ui/progress.js";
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
  const progressValue = transferProgressValue(transfer);
  return (
    <Item className="transfer-item" role="listitem" size="xs" variant="outline">
      <ItemMedia>
        <span aria-hidden="true" className={model.statusDotClassName} />
      </ItemMedia>
      <ItemContent className="transfer-summary">
        <ItemTitle>
          <strong>{model.keyLabel}</strong>
        </ItemTitle>
        <ItemDescription>{model.summary}</ItemDescription>
        {progressValue !== undefined && (
          <Progress
            aria-label={`Transfer progress for ${model.keyLabel}`}
            className="transfer-progress"
            value={progressValue}
          />
        )}
      </ItemContent>
      <ItemActions className="transfer-actions">
        {model.cancelAction && (
          <Button
            aria-label={model.cancelAction.ariaLabel}
            onClick={() => onCancel(transfer.id)}
            size="icon"
            type="button"
            variant="outline"
          >
            <X data-icon="inline-start" />
          </Button>
        )}
        {model.localActions.map((action) => (
          <Button
            aria-label={action.ariaLabel}
            key={action.kind}
            onClick={() =>
              handleTransferLocalAction(action.kind, action.destination, {
                onCopyPath,
                onOpen,
                onReveal,
              })
            }
            type="button"
            variant="outline"
          >
            {action.label}
          </Button>
        ))}
        {model.retryAction && (
          <Button
            aria-label={model.retryAction.ariaLabel}
            onClick={() => onRetry(transfer.id)}
            type="button"
            variant="outline"
          >
            Retry
          </Button>
        )}
      </ItemActions>
    </Item>
  );
}

function transferProgressValue(transfer: TransferItem): number | undefined {
  if (transfer.status !== "running" || !transfer.bytesTotal || transfer.bytesTotal <= 0) {
    return undefined;
  }

  return Math.min(100, Math.max(0, (transfer.bytesDone / transfer.bytesTotal) * 100));
}
