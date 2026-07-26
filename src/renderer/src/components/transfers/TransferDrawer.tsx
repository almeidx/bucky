/* oxlint-disable jsx-a11y/prefer-tag-over-role -- shadcn Card has a fixed div root, so role=region preserves the transfer panel landmark. */
import { useState, type ReactElement } from "react";
import { Card, CardContent } from "../ui/card.js";
import { Tabs } from "../ui/tabs.js";
import { TransferActivityPanels, TransferActivityTabList } from "./TransferActivityTabs.js";
import { TransferDrawerHeader } from "./TransferDrawerHeader.js";
import {
  defaultTransferActivityTab,
  partitionTransferActivity,
  transferActivityEntryCount,
  transferActivitySummary,
  transferActivityTabHasEntries,
  type TransferActivityTab,
} from "./transferDrawerListState.js";
import type { TransferDrawerProps } from "./transferDrawerTypes.js";

export type { TransferDrawerProps } from "./transferDrawerTypes.js";

interface TransferDrawerComponentProps extends TransferDrawerProps {
  onHideActivation(trigger: HTMLButtonElement, keyboard: boolean): void;
}

export function TransferDrawer({
  open,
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
  onHideActivation,
}: TransferDrawerComponentProps): ReactElement | null {
  const [preferredTab, setPreferredTab] = useState<TransferActivityTab>("active");

  if (!open) {
    return null;
  }

  const sections = partitionTransferActivity(transfers, reports);
  const hasActivity =
    transferActivityEntryCount(sections.active) + transferActivityEntryCount(sections.history) > 0;
  const activeSummary = transferActivitySummary(sections);
  const summary =
    sections.active.reports[0]?.summary ??
    (transferActivityEntryCount(sections.active) > 0
      ? activeSummary
      : (sections.history.reports[0]?.summary ?? activeSummary));
  const selectedTab = transferActivityTabHasEntries(sections, preferredTab)
    ? preferredTab
    : defaultTransferActivityTab(sections);
  const activeCount = transferActivityEntryCount(sections.active);
  const historyCount = transferActivityEntryCount(sections.history);

  const card = (
    <Card
      aria-label="Transfers"
      className="transfer-drawer row-start-4 min-h-0"
      role="region"
      size="sm"
    >
      <TransferDrawerHeader
        summary={summary}
        tabList={
          hasActivity ? (
            <TransferActivityTabList activeCount={activeCount} historyCount={historyCount} />
          ) : undefined
        }
        onHideActivation={onHideActivation}
        onToggle={onToggle}
      />
      {hasActivity && (
        <CardContent className="flex min-h-0 flex-1">
          <TransferActivityPanels
            sections={sections}
            onCancel={onCancel}
            onCancelOperation={onCancelOperation}
            onCopyPath={onCopyPath}
            onOpen={onOpen}
            onReveal={onReveal}
            onRetry={onRetry}
            onRetryOperation={onRetryOperation}
          />
        </CardContent>
      )}
    </Card>
  );

  return hasActivity ? (
    <Tabs
      className="contents"
      value={selectedTab}
      onValueChange={(value) => setPreferredTab(value as TransferActivityTab)}
    >
      {card}
    </Tabs>
  ) : (
    card
  );
}
