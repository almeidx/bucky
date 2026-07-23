import type { ReactElement } from "react";
import type { TransferItem } from "../../../../shared/types.js";
import { Badge } from "../ui/badge.js";
import { ItemGroup } from "../ui/item.js";
import { ScrollArea } from "../ui/scroll-area.js";
import { TransferListItem } from "./TransferListItem.js";
import { visibleTransfers } from "./transferDrawerListState.js";
import type { TransferDrawerTransferActions } from "./transferDrawerTypes.js";

interface TransferListProps extends TransferDrawerTransferActions {
  transfers: TransferItem[];
}

export function TransferList({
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
  const { hiddenCount, visibleItems } = visibleTransfers(transfers);
  return (
    <ScrollArea className="transfer-list h-[132px]">
      <div className="flex flex-col gap-2 px-2.5 pb-2.5">
        <ItemGroup>
          {visibleItems.map((transfer) => (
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
        {hiddenCount > 0 && <Badge variant="outline">{hiddenCount} more transfer(s)</Badge>}
      </div>
    </ScrollArea>
  );
}
