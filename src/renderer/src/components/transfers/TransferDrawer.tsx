/* oxlint-disable jsx-a11y/prefer-tag-over-role -- shadcn Card has a fixed div root, so role=region preserves the transfer panel landmark. */
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type MutableRefObject,
  type ReactElement,
} from "react";
import { Card, CardContent } from "../ui/card.js";
import { Tabs } from "../ui/tabs.js";
import {
  TransferActivityEmpty,
  TransferActivityPanels,
  TransferActivityTabList,
} from "./TransferActivityTabs.js";
import { TransferDrawerHeader } from "./TransferDrawerHeader.js";
import {
  defaultTransferActivityTab,
  partitionTransferActivity,
  transferActivityEntryCount,
  transferActivitySummary,
  type TransferActivityTab,
} from "./transferDrawerListState.js";
import { TRANSFER_DRAWER_REGION_ID } from "./transferDrawerSemantics.js";
import type { TransferDrawerProps } from "./transferDrawerTypes.js";

export function TransferDrawer({
  open,
  connectionDisplayNames,
  transfers,
  reports,
  onToggle,
  onCancel,
  onCancelOperation,
  onCopyPath,
  onOpen,
  onReveal,
  onRetry,
  onRetryOperation,
  pendingActionKeys,
}: TransferDrawerProps): ReactElement | null {
  const sections = partitionTransferActivity(transfers, reports);
  const defaultTab = defaultTransferActivityTab(sections);
  const hasActivity =
    transferActivityEntryCount(sections.active) + transferActivityEntryCount(sections.history) > 0;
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
        target instanceof Element
          ? target.closest<HTMLElement>("[data-transfer-action][data-transfer-id]")
          : null;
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
          hasActivity ? (
            <TransferActivityTabList activeCount={activeCount} historyCount={historyCount} />
          ) : undefined
        }
        onToggle={onToggle}
      />
      <CardContent className="flex min-h-0 flex-1">
        {hasActivity ? (
          <TransferActivityPanels
            connectionDisplayNames={connectionDisplayNames}
            sections={sections}
            pendingActionKeys={pendingActionKeys}
            onCancel={onCancel}
            onCancelOperation={onCancelOperation}
            onCopyPath={onCopyPath}
            onOpen={onOpen}
            onReveal={onReveal}
            onRetry={onRetry}
            onRetryOperation={onRetryOperation}
          />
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

interface FocusedTransferAction {
  action: string;
  transferId: string;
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
  const preferredAction =
    focusedAction.action === "copy" || focusedAction.action === "reveal" ? "menu" : undefined;
  const survivingAction =
    rowActions.find((candidate) => candidate.dataset.transferAction === preferredAction) ??
    rowActions[0];
  const fallback =
    survivingAction ??
    region?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]') ??
    region?.querySelector<HTMLElement>('[aria-label="Hide activity panel"]');
  focusedTransferActionRef.current = undefined;
  fallback?.focus();
}
