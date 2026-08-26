import type { ReactElement } from "react";
import type { TransferItem } from "../../../../shared/types.js";
import { ItemGroup } from "../ui/item.js";
import { TransferListItem } from "./TransferListItem.js";
import type { TransferDrawerTransferActions } from "./transferDrawerTypes.js";

interface TransferListProps extends TransferDrawerTransferActions {
  connectionDisplayNames: ReadonlyMap<TransferItem["connectionId"], string>;
  transfers: TransferItem[];
}

export function TransferList({
  connectionDisplayNames,
  transfers,
  pendingActionKeys,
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
            connectionDisplayName={connectionDisplayNames.get(transfer.connectionId)}
            key={transfer.id}
            transfer={transfer}
            pendingActionKeys={pendingActionKeys}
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
