/* oxlint-disable jsx-a11y/prefer-tag-over-role -- shadcn Card has a fixed div root, so role=region preserves the transfer panel landmark. */
import { ChevronUp } from "lucide-react";
import {
	useEffect,
	useLayoutEffect,
	useRef,
	useState,
	type MutableRefObject,
	type ReactElement,
	type ReactNode,
} from "react";
import type { OperationReport, TransferItem } from "../../../../../shared/types.js";
import { toggleTransferDrawer } from "../../../app/workspaceLayout.js";
import { Button } from "../../../components/ui/button.js";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "../../../components/ui/card.js";
import { Tabs } from "../../../components/ui/tabs.js";
import { Tooltip, TooltipContent, TooltipTrigger } from "../../../components/ui/tooltip.js";
import { pendingTransferRowAction, usePendingTransferActionKeys } from "./transferActivityActions.js";
import { TransferActivityEmpty, TransferActivityPanels, TransferActivityTabList } from "./TransferActivityTabs.js";
import {
	defaultTransferActivityTab,
	partitionTransferActivity,
	transferActivityEntryCount,
	transferActivitySummary,
	type TransferActivitySections,
	type TransferActivityTab,
} from "./transferDrawerListState.js";

export const TRANSFER_DRAWER_REGION_ID = "workspace-activity";

interface TransferDrawerProps {
	connectionDisplayNames: ReadonlyMap<TransferItem["connectionId"], string>;
	open: boolean;
	transfers: TransferItem[];
	reports: OperationReport[];
}

export function TransferDrawer({
	open,
	connectionDisplayNames,
	transfers,
	reports,
}: TransferDrawerProps): ReactElement | null {
	const pendingActionKeys = usePendingTransferActionKeys();
	const [pendingTransferTabs] = useState(() => new Map<TransferItemId, TransferActivityTab>());
	const sections = pinPendingTransferGroups(
		partitionTransferActivity(transfers, reports),
		pendingActionKeys,
		pendingTransferTabs,
	);
	const defaultTab = defaultTransferActivityTab(sections);
	const hasActivity = transferActivityEntryCount(sections.active) + transferActivityEntryCount(sections.history) > 0;
	const [selectedTab, setSelectedTab] = useState<TransferActivityTab>(defaultTab);
	const previousOpenRef = useRef(false);
	const hadActivityWhileOpenRef = useRef(false);
	const focusWasInSelectedPanelRef = useRef(false);
	const focusedTransferActionRef = useRef<FocusedTransferAction | undefined>(undefined);

	useLayoutEffect(() => {
		if (open && !previousOpenRef.current) {
			setSelectedTab(defaultTab);
			hadActivityWhileOpenRef.current = hasActivity;
		} else if (open && hasActivity && !hadActivityWhileOpenRef.current) {
			setSelectedTab(defaultTab);
			hadActivityWhileOpenRef.current = true;
		} else if (!open) {
			hadActivityWhileOpenRef.current = false;
		}
		previousOpenRef.current = open;
	}, [defaultTab, hasActivity, open]);

	useLayoutEffect(() => {
		restoreVanishedTransferActionFocus(focusedTransferActionRef);
	});

	useLayoutEffect(() => {
		if (open && focusWasInSelectedPanelRef.current && document.activeElement === document.body) {
			document
				.getElementById(TRANSFER_DRAWER_REGION_ID)
				?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')
				?.focus();
		}
	}, [open, reports, transfers]);

	useEffect(() => {
		if (!open) {
			return;
		}
		const updateFocusLocation = (event?: FocusEvent): void => {
			const region = document.getElementById(TRANSFER_DRAWER_REGION_ID);
			const selectedPanel = region?.querySelector<HTMLElement>('[role="tabpanel"]:not([hidden])');
			focusWasInSelectedPanelRef.current = Boolean(selectedPanel?.contains(document.activeElement));
			const target = event?.target ?? document.activeElement;
			const action =
				target instanceof Element ? target.closest<HTMLElement>("[data-transfer-action][data-transfer-id]") : null;
			focusedTransferActionRef.current = action
				? {
						action: action.dataset.transferAction ?? "",
						transferId: action.dataset.transferId ?? "",
					}
				: undefined;
		};
		updateFocusLocation();
		document.addEventListener("focusin", updateFocusLocation);
		return () => document.removeEventListener("focusin", updateFocusLocation);
	}, [open]);

	if (!open) {
		return null;
	}

	const activeCount = transferActivityEntryCount(sections.active);
	const historyCount = transferActivityEntryCount(sections.history);

	const card = (
		<Card
			aria-label="Activity"
			className="transfer-drawer row-start-4 min-h-0 [@media(min-height:48rem)]:@min-[60rem]/workspace:@max-[79.5rem]/workspace:max-h-[min(32vh,18rem)]!"
			id={TRANSFER_DRAWER_REGION_ID}
			role="region"
			size="sm"
		>
			<TransferDrawerHeader
				summary={hasActivity ? transferActivitySummary(sections) : undefined}
				tabList={
					hasActivity ? <TransferActivityTabList activeCount={activeCount} historyCount={historyCount} /> : undefined
				}
			/>
			<CardContent className="flex min-h-0 flex-1">
				{hasActivity ? (
					<TransferActivityPanels connectionDisplayNames={connectionDisplayNames} sections={sections} />
				) : (
					<TransferActivityEmpty title="No activity yet" />
				)}
			</CardContent>
		</Card>
	);

	return hasActivity ? (
		<Tabs
			className="contents"
			value={selectedTab}
			onValueChange={(value) => setSelectedTab(value as TransferActivityTab)}
		>
			{card}
		</Tabs>
	) : (
		card
	);
}

function TransferDrawerHeader({ summary, tabList }: { summary?: string; tabList?: ReactNode }): ReactElement {
	return (
		<CardHeader className="min-w-0">
			<CardTitle>Activity</CardTitle>
			{summary && <CardDescription className="min-w-0 truncate">{summary}</CardDescription>}
			<CardAction className="flex items-center gap-2">
				{tabList}
				<Tooltip>
					<TooltipTrigger
						render={
							<Button
								aria-controls={TRANSFER_DRAWER_REGION_ID}
								aria-label="Hide activity panel"
								size="icon"
								type="button"
								variant="ghost"
								onClick={() => void toggleTransferDrawer()}
							/>
						}
					>
						<ChevronUp data-icon="inline-start" />
					</TooltipTrigger>
					<TooltipContent>Hide activity panel</TooltipContent>
				</Tooltip>
			</CardAction>
		</CardHeader>
	);
}

interface FocusedTransferAction {
	action: string;
	transferId: string;
}

type TransferItemId = TransferItem["id"];

function pinPendingTransferGroups(
	sections: TransferActivitySections,
	pendingActionKeys: ReadonlySet<string>,
	pendingTransferTabs: Map<TransferItemId, TransferActivityTab>,
): TransferActivitySections {
	const currentTabs = new Map<TransferItemId, TransferActivityTab>();
	for (const tab of ["active", "history"] as const) {
		for (const group of sections[tab].groups) {
			for (const transfer of group.transfers) {
				currentTabs.set(transfer.id, tab);
			}
		}
	}

	for (const [transferId, tab] of currentTabs) {
		if (pendingTransferRowAction(transferId, pendingActionKeys)) {
			if (!pendingTransferTabs.has(transferId)) {
				pendingTransferTabs.set(transferId, tab);
			}
		} else {
			pendingTransferTabs.delete(transferId);
		}
	}
	for (const transferId of pendingTransferTabs.keys()) {
		if (!currentTabs.has(transferId)) {
			pendingTransferTabs.delete(transferId);
		}
	}

	const activeGroups: TransferActivitySections["active"]["groups"] = [];
	const historyGroups: TransferActivitySections["history"]["groups"] = [];
	for (const tab of ["active", "history"] as const) {
		for (const group of sections[tab].groups) {
			const pinnedTab = group.transfers
				.map((transfer) => pendingTransferTabs.get(transfer.id))
				.find((pendingTab) => pendingTab !== undefined);
			(pinnedTab === "active" || (!pinnedTab && tab === "active") ? activeGroups : historyGroups).push(group);
		}
	}
	return { active: { groups: activeGroups }, history: { groups: historyGroups } };
}

function restoreVanishedTransferActionFocus(
	focusedTransferActionRef: MutableRefObject<FocusedTransferAction | undefined>,
): void {
	const focusedAction = focusedTransferActionRef.current;
	if (!focusedAction) {
		return;
	}
	const activeElement = document.activeElement;
	if (
		activeElement instanceof HTMLElement &&
		activeElement.dataset.transferAction === focusedAction.action &&
		activeElement.dataset.transferId === focusedAction.transferId
	) {
		return;
	}
	if (activeElement && activeElement !== document.body) {
		focusedTransferActionRef.current = undefined;
		return;
	}
	const region = document.getElementById(TRANSFER_DRAWER_REGION_ID);
	const rowActions = Array.from(
		region?.querySelectorAll<HTMLElement>("[data-transfer-action][data-transfer-id]") ?? [],
	).filter(
		(candidate) =>
			candidate.dataset.transferId === focusedAction.transferId &&
			!candidate.hasAttribute("disabled") &&
			!candidate.closest("[hidden], [aria-hidden='true']"),
	);
	const preferredAction = focusedAction.action === "copy" || focusedAction.action === "reveal" ? "menu" : undefined;
	const survivingAction =
		rowActions.find((candidate) => candidate.dataset.transferAction === preferredAction) ?? rowActions[0];
	const fallback =
		survivingAction ??
		region?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]') ??
		region?.querySelector<HTMLElement>('[aria-label="Hide activity panel"]');
	focusedTransferActionRef.current = undefined;
	fallback?.focus();
}
