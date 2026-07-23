import type { ReactElement } from "react";
import { Collapsible, CollapsibleContent } from "../ui/collapsible.js";
import { Item } from "../ui/item.js";
import { Separator } from "../ui/separator.js";
import { TransferActivityTabs } from "./TransferActivityTabs.js";
import { TransferDrawerHeader } from "./TransferDrawerHeader.js";
import {
  partitionTransferActivity,
  transferActivityEntryCount,
  transferActivitySummary,
} from "./transferDrawerListState.js";
import type { TransferDrawerProps } from "./transferDrawerTypes.js";

export type { TransferDrawerProps } from "./transferDrawerTypes.js";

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
}: TransferDrawerProps): ReactElement | null {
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

  return (
    <Item
      render={<section aria-label="Transfers" />}
      className="transfer-drawer gap-0 p-0"
      variant="muted"
    >
      <Collapsible className="contents" open onOpenChange={(nextOpen) => !nextOpen && onToggle()}>
        <TransferDrawerHeader summary={summary} />
        <CollapsibleContent className="contents">
          {hasActivity && (
            <>
              <Separator className="basis-full" />
              <TransferActivityTabs
                sections={sections}
                onCancel={onCancel}
                onCancelOperation={onCancelOperation}
                onCopyPath={onCopyPath}
                onOpen={onOpen}
                onReveal={onReveal}
                onRetry={onRetry}
                onRetryOperation={onRetryOperation}
              />
            </>
          )}
        </CollapsibleContent>
      </Collapsible>
    </Item>
  );
}
