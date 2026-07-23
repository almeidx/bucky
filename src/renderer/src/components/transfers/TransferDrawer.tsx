import type { ReactElement } from "react";
import { Collapsible, CollapsibleContent } from "../ui/collapsible.js";
import { Item } from "../ui/item.js";
import { Separator } from "../ui/separator.js";
import { OperationReportList } from "./OperationReportList.js";
import { TransferDrawerHeader } from "./TransferDrawerHeader.js";
import { TransferList } from "./TransferList.js";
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

  return (
    <Item render={<section aria-label="Transfers" />} className="transfer-drawer" variant="muted">
      <Collapsible className="contents" open onOpenChange={(nextOpen) => !nextOpen && onToggle()}>
        <TransferDrawerHeader summary={reports[0]?.summary ?? ""} />
        <Separator className="basis-full" />
        <CollapsibleContent className="contents">
          <TransferList
            transfers={transfers}
            onCancel={onCancel}
            onCopyPath={onCopyPath}
            onOpen={onOpen}
            onReveal={onReveal}
            onRetry={onRetry}
          />
          {transfers.length > 0 && reports.length > 0 && <Separator className="basis-full" />}
          <OperationReportList
            reports={reports}
            onCancelOperation={onCancelOperation}
            onRetryOperation={onRetryOperation}
          />
        </CollapsibleContent>
      </Collapsible>
    </Item>
  );
}
