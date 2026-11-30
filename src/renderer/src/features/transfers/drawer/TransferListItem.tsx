import { Copy, Ellipsis, FolderOpen, X } from "lucide-react";
import { useState, type ReactElement } from "react";
import type { TransferItem } from "../../../../../shared/types.js";
import { Badge } from "../../../components/ui/badge.js";
import { Button } from "../../../components/ui/button.js";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuGroup,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from "../../../components/ui/dropdown-menu.js";
import { Item, ItemActions, ItemContent, ItemDescription, ItemTitle } from "../../../components/ui/item.js";
import { Progress } from "../../../components/ui/progress.js";
import { Spinner } from "../../../components/ui/spinner.js";
import { Tooltip, TooltipContent, TooltipTrigger } from "../../../components/ui/tooltip.js";
import {
	cancelTransfer,
	copyTransferLocalPath,
	openTransferLocalPath,
	pendingTransferRowAction,
	retryTransfer,
	revealTransferLocalPath,
	usePendingTransferActionKeys,
} from "./transferActivityActions.js";
import {
	buildTransferItemModel,
	formatTransferByteProgress,
	type TransferLocalActionKind,
} from "./transferDrawerItemModel.js";

/* oxlint-disable jsx-a11y/prefer-tag-over-role -- shadcn ItemGroup is a role=list div, so composed Item children need role=listitem rather than invalid li children. */

interface TransferListItemProps {
	connectionDisplayName?: string;
	transfer: TransferItem;
}

export function TransferListItem({ connectionDisplayName, transfer }: TransferListItemProps): ReactElement {
	const pendingActionKeys = usePendingTransferActionKeys();
	const [secondaryActionsOpen, setSecondaryActionsOpen] = useState(false);
	const model = buildTransferItemModel(transfer, connectionDisplayName);
	const progress = transferProgress(transfer);
	const pendingAction = pendingTransferRowAction(transfer.id, pendingActionKeys);
	const rowPending = pendingAction !== undefined;
	const pendingAvailabilityModel =
		pendingAction === "cancel"
			? buildTransferItemModel({ ...transfer, status: "running" }, connectionDisplayName)
			: pendingAction === "retry"
				? buildTransferItemModel({ ...transfer, status: "failed" }, connectionDisplayName)
				: undefined;
	const cancelAction = model.cancelAction ?? pendingAvailabilityModel?.cancelAction;
	const retryAction = model.retryAction ?? pendingAvailabilityModel?.retryAction;
	const openAction = model.localActions.find((action) => action.kind === "open");
	const secondaryActions = model.localActions.filter((action) => action.kind !== "open");
	const secondaryPendingAction = secondaryActions.find((action) => action.kind === pendingAction);
	return (
		<Item
			className="max-w-full min-w-0 overflow-hidden"
			data-transfer-id={transfer.id}
			role="listitem"
			size="xs"
			variant="outline"
		>
			<ItemContent className="min-w-0">
				<ItemTitle className="w-full min-w-0">
					<span className="min-w-0 flex-1 truncate" title={model.keyLabel}>
						{model.keyLabel}
					</span>
					<Badge className="shrink-0" variant={model.statusVariant}>
						{model.statusLabel}
					</Badge>
				</ItemTitle>
				<ItemDescription>{model.summary}</ItemDescription>
				{progress && (
					<Progress
						aria-label={`Transfer progress for ${model.keyLabel}`}
						aria-valuetext={progress.valueText}
						value={progress.value}
					/>
				)}
			</ItemContent>
			<ItemActions className="ml-auto shrink-0">
				{cancelAction && (
					<Tooltip>
						<TooltipTrigger
							render={
								<Button
									aria-label={pendingAction === "cancel" ? cancelAction.pendingLabel : cancelAction.ariaLabel}
									data-transfer-action="cancel"
									data-transfer-id={transfer.id}
									disabled={rowPending}
									onClick={async () => cancelTransfer(transfer.id, cancelAction.ariaLabel)}
									size="icon"
									type="button"
									variant="outline"
								/>
							}
						>
							{pendingAction === "cancel" ? (
								<Spinner aria-hidden="true" data-icon="inline-start" />
							) : (
								<X data-icon="inline-start" />
							)}
						</TooltipTrigger>
						<TooltipContent>
							{pendingAction === "cancel" ? cancelAction.pendingLabel : "Cancel transfer"}
						</TooltipContent>
					</Tooltip>
				)}
				{openAction && (
					<Button
						aria-label={pendingAction === "open" ? pendingLocalActionLabel(openAction) : openAction.ariaLabel}
						data-transfer-action="open"
						data-transfer-id={transfer.id}
						disabled={rowPending}
						onClick={async () => openTransferLocalPath(transfer.id, openAction.destination)}
						type="button"
						variant="outline"
					>
						{pendingAction === "open" && <Spinner aria-hidden="true" data-icon="inline-start" />}
						{pendingAction === "open" ? "Opening" : openAction.label}
					</Button>
				)}
				{secondaryActions.length > 0 && (
					<DropdownMenu
						open={secondaryActionsOpen}
						onOpenChange={(open) => {
							if (!rowPending) {
								setSecondaryActionsOpen(open);
							}
						}}
					>
						<DropdownMenuTrigger
							disabled={rowPending}
							render={
								<Button
									aria-label={
										secondaryPendingAction ? pendingLocalActionLabel(secondaryPendingAction) : model.moreActionsLabel
									}
									data-transfer-action="menu"
									data-transfer-id={transfer.id}
									disabled={rowPending}
									size="icon"
									type="button"
									variant="outline"
								/>
							}
						>
							{pendingAction === "copy" || pendingAction === "reveal" ? (
								<Spinner aria-hidden="true" data-icon="inline-start" />
							) : (
								<Ellipsis data-icon="inline-start" />
							)}
						</DropdownMenuTrigger>
						<DropdownMenuContent align="end">
							<DropdownMenuGroup>
								{secondaryActions.map((action) => (
									<DropdownMenuItem
										aria-label={pendingAction === action.kind ? pendingLocalActionLabel(action) : action.ariaLabel}
										closeOnClick={false}
										data-transfer-action={action.kind}
										data-transfer-id={transfer.id}
										disabled={rowPending}
										key={action.kind}
										onClick={async () => {
											await runTransferLocalAction(transfer.id, action.kind, action.destination);
											setSecondaryActionsOpen(false);
										}}
									>
										{pendingAction === action.kind ? (
											<Spinner aria-hidden="true" data-icon="inline-start" />
										) : action.kind === "reveal" ? (
											<FolderOpen />
										) : (
											<Copy />
										)}
										{pendingAction === action.kind ? pendingLocalActionLabel(action) : action.label}
									</DropdownMenuItem>
								))}
							</DropdownMenuGroup>
						</DropdownMenuContent>
					</DropdownMenu>
				)}
				{retryAction && (
					<Button
						aria-label={pendingAction === "retry" ? retryAction.pendingLabel : retryAction.ariaLabel}
						data-transfer-action="retry"
						data-transfer-id={transfer.id}
						disabled={rowPending}
						onClick={async () => retryTransfer(transfer.id, retryAction.ariaLabel)}
						type="button"
						variant="outline"
					>
						{pendingAction === "retry" && <Spinner aria-hidden="true" data-icon="inline-start" />}
						{pendingAction === "retry" ? "Retrying" : "Retry"}
					</Button>
				)}
			</ItemActions>
		</Item>
	);
}

function pendingLocalActionLabel(action: { ariaLabel: string; kind: TransferLocalActionKind }): string {
	if (action.kind === "copy") {
		return action.ariaLabel.replace(/^Copy/u, "Copying");
	}
	if (action.kind === "reveal") {
		return action.ariaLabel.replace(/^Reveal/u, "Revealing");
	}
	return action.ariaLabel.replace(/^Open/u, "Opening");
}

function transferProgress(transfer: TransferItem): { value: number; valueText: string } | undefined {
	if (
		(transfer.status !== "running" && transfer.status !== "canceling") ||
		!transfer.bytesTotal ||
		transfer.bytesTotal <= 0
	) {
		return undefined;
	}

	const completed = Math.min(transfer.bytesTotal, Math.max(0, transfer.bytesDone));
	const value = Math.min(100, Math.max(0, (completed / transfer.bytesTotal) * 100));
	return {
		value,
		valueText: `${formatTransferByteProgress({ ...transfer, bytesDone: completed })}, ${Math.round(value)}%`,
	};
}

function runTransferLocalAction(
	id: TransferItem["id"],
	kind: TransferLocalActionKind,
	destination: string,
): Promise<void> {
	switch (kind) {
		case "copy":
			return copyTransferLocalPath(id, destination);
		case "open":
			return openTransferLocalPath(id, destination);
		case "reveal":
			return revealTransferLocalPath(id, destination);
	}
}
