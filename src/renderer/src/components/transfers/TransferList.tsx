import { ChevronDown } from "lucide-react";
import type { ReactElement } from "react";
import type { TransferItem } from "../../../../shared/types.js";
import { Badge } from "../ui/badge.js";
import { Button } from "../ui/button.js";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "../ui/collapsible.js";
import { ItemGroup } from "../ui/item.js";
import { TransferListItem } from "./TransferListItem.js";
import type { TransferDrawerTransferActions } from "./transferDrawerTypes.js";

interface TransferListProps extends TransferDrawerTransferActions {
  collapse?: boolean;
  transfers: TransferItem[];
}

export function TransferList({
  collapse = false,
  transfers,
  onCancel,
  onCopyPath,
  onOpen,
  onReveal,
  onRetry,
}: TransferListProps): ReactElement | null {
  if (transfers.length === 0) {
    return null;
  }

  const transferItems = (
    <ItemGroup>
      {transfers.map((transfer) => (
        <TransferListItem
          key={transfer.id}
          transfer={transfer}
          onCancel={onCancel}
          onCopyPath={onCopyPath}
          onOpen={onOpen}
          onReveal={onReveal}
          onRetry={onRetry}
        />
      ))}
    </ItemGroup>
  );

  if (collapse) {
    return (
      <Collapsible className="transfer-list group/transfer-list">
        <CollapsibleTrigger
          render={
            <Button
              aria-label={`Toggle recent transfers (${transfers.length})`}
              className="w-full justify-between"
              size="sm"
              type="button"
              variant="ghost"
            />
          }
        >
          Recent transfers
          <span className="flex items-center gap-1.5">
            <Badge variant="secondary">{transfers.length}</Badge>
            <ChevronDown
              className="transition-transform group-data-open/transfer-list:rotate-180"
              data-icon="inline-end"
            />
          </span>
        </CollapsibleTrigger>
        <CollapsibleContent className="pt-2">{transferItems}</CollapsibleContent>
      </Collapsible>
    );
  }

  return <div className="transfer-list">{transferItems}</div>;
}
