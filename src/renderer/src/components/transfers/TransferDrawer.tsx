import type { ReactElement } from "react";
import { Collapsible, CollapsibleContent } from "../ui/collapsible.js";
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
    <section aria-label="Transfers" className="transfer-drawer">
      <Collapsible open onOpenChange={(nextOpen) => !nextOpen && onToggle()}>
        <TransferDrawerHeader summary={reports[0]?.summary ?? ""} />
        <CollapsibleContent className="transfer-drawer-content">
          <TransferList
            transfers={transfers}
            onCancel={onCancel}
            onCopyPath={onCopyPath}
            onOpen={onOpen}
            onReveal={onReveal}
            onRetry={onRetry}
          />
          {transfers.length > 0 && reports.length > 0 && (
            <Separator className="transfer-drawer-separator" />
          )}
          <OperationReportList
            reports={reports}
            onCancelOperation={onCancelOperation}
            onRetryOperation={onRetryOperation}
          />
        </CollapsibleContent>
      </Collapsible>
    </section>
  );
}
