import type { ReactElement } from "react";
import type { TransferItem } from "../../../../shared/types.js";
import { Badge } from "../ui/badge.js";
import { ItemGroup } from "../ui/item.js";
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
}: TransferListProps): ReactElement {
  const { hiddenCount, visibleItems } = visibleTransfers(transfers);
  return (
    <div className="transfer-list">
      <ItemGroup className="transfer-item-group">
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
      {hiddenCount > 0 && (
        <Badge className="transfer-overflow-count" variant="outline">
          {hiddenCount} more transfer(s)
        </Badge>
      )}
    </div>
  );
}
