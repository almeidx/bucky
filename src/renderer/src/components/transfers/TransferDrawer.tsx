import type { ReactElement } from "react";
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
      <TransferDrawerHeader summary={reports[0]?.summary ?? ""} onToggle={onToggle} />
      <TransferList
        transfers={transfers}
        onCancel={onCancel}
        onCopyPath={onCopyPath}
        onOpen={onOpen}
        onReveal={onReveal}
        onRetry={onRetry}
      />
      <OperationReportList
        reports={reports}
        onCancelOperation={onCancelOperation}
        onRetryOperation={onRetryOperation}
      />
    </section>
  );
}
