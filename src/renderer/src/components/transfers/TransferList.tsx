import type { ReactElement } from "react";
import type { TransferItem } from "../../../../shared/types.js";
import { ItemGroup } from "../ui/item.js";
import { TransferListItem } from "./TransferListItem.js";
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

  return (
    <div className="transfer-list min-w-0">
      <ItemGroup className="min-w-0">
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
    </div>
  );
}
