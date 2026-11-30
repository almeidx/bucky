import type { ReactElement } from "react";
import type { TransferItem } from "../../../../../shared/types.js";
import { ItemGroup } from "../../../components/ui/item.js";
import { TransferListItem } from "./TransferListItem.js";

interface TransferListProps {
	connectionDisplayNames: ReadonlyMap<TransferItem["connectionId"], string>;
	transfers: TransferItem[];
}

export function TransferList({ connectionDisplayNames, transfers }: TransferListProps): ReactElement | null {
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
					/>
				))}
			</ItemGroup>
		</div>
	);
}
