import { X } from "lucide-react";
import { type ReactElement } from "react";
import { type TransferItem } from "../../../../shared/types.js";
import { Badge } from "../ui/badge.js";
import { ButtonGroup } from "../ui/button-group.js";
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
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/tooltip.js";
import {
  buildTransferItemModel,
  type TransferLocalActionKind,
} from "./transferDrawerTransferItemModel.js";
import { type TransferDrawerTransferActions } from "./transferDrawerTypes.js";

/* oxlint-disable jsx-a11y/prefer-tag-over-role -- shadcn ItemGroup is a role=list div, so composed Item children need role=listitem rather than invalid li children. */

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
    <Item role="listitem" size="xs" variant="outline">
      <ItemMedia>
        <Badge variant={model.statusVariant}>{model.statusLabel}</Badge>
      </ItemMedia>
      <ItemContent>
        <ItemTitle>{model.keyLabel}</ItemTitle>
        <ItemDescription>{model.summary}</ItemDescription>
        {progressValue !== undefined && (
          <Progress aria-label={`Transfer progress for ${model.keyLabel}`} value={progressValue} />
        )}
      </ItemContent>
      <ItemActions>
        {model.cancelAction && (
          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  aria-label={model.cancelAction.ariaLabel}
                  onClick={() => onCancel(transfer.id)}
                  size="icon"
                  type="button"
                  variant="outline"
                />
              }
            >
              <X data-icon="inline-start" />
            </TooltipTrigger>
            <TooltipContent>Cancel transfer</TooltipContent>
          </Tooltip>
        )}
        {model.localActions.length > 0 && (
          <ButtonGroup aria-label="Local transfer actions">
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
          </ButtonGroup>
        )}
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
