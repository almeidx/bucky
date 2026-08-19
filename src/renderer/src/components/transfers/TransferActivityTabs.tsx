import { type ReactElement } from "react";
import { type OperationReport } from "../../../../shared/types.js";
import { Badge } from "../ui/badge.js";
import { ScrollArea } from "../ui/scroll-area.js";
import { Separator } from "../ui/separator.js";
import { TabsContent, TabsList, TabsTrigger } from "../ui/tabs.js";
import { OperationReportItem } from "./OperationReportItem.js";
import { TransferList } from "./TransferList.js";
import {
  type TransferActivitySection,
  type TransferActivitySections,
  type TransferActivityTab,
} from "./transferDrawerListState.js";
import {
  type TransferDrawerOperationActions,
  type TransferDrawerTransferActions,
} from "./transferDrawerTypes.js";

interface TransferActivityPanelsProps
  extends TransferDrawerOperationActions, TransferDrawerTransferActions {
  sections: TransferActivitySections;
}

export function TransferActivityTabList({
  activeCount,
  historyCount,
}: {
  activeCount: number;
  historyCount: number;
}): ReactElement {
  return (
    <TabsList aria-label="Transfer activity">
      <TabsTrigger disabled={activeCount === 0} value="active">
        Active
        <Badge variant="secondary">{activeCount}</Badge>
      </TabsTrigger>
      <TabsTrigger disabled={historyCount === 0} value="history">
        History
        <Badge variant="secondary">{historyCount}</Badge>
      </TabsTrigger>
    </TabsList>
  );
}

export function TransferActivityPanels({
  sections,
  onCancel,
  onCancelOperation,
  onCopyPath,
  onOpen,
  onReveal,
  onRetry,
  onRetryOperation,
}: TransferActivityPanelsProps): ReactElement {
  return (
    <>
      <TransferActivityPanel
        history={false}
        section={sections.active}
        value="active"
        onCancel={onCancel}
        onCancelOperation={onCancelOperation}
        onCopyPath={onCopyPath}
        onOpen={onOpen}
        onReveal={onReveal}
        onRetry={onRetry}
        onRetryOperation={onRetryOperation}
      />
      <TransferActivityPanel
        history
        section={sections.history}
        value="history"
        onCancel={onCancel}
        onCancelOperation={onCancelOperation}
        onCopyPath={onCopyPath}
        onOpen={onOpen}
        onReveal={onReveal}
        onRetry={onRetry}
        onRetryOperation={onRetryOperation}
      />
    </>
  );
}

interface TransferActivityPanelProps
  extends TransferDrawerOperationActions, TransferDrawerTransferActions {
  history: boolean;
  section: TransferActivitySection;
  value: TransferActivityTab;
}

function TransferActivityPanel({
  history,
  section,
  value,
  onCancel,
  onCancelOperation,
  onCopyPath,
  onOpen,
  onReveal,
  onRetry,
  onRetryOperation,
}: TransferActivityPanelProps): ReactElement {
  return (
    <TabsContent className="min-h-0" value={value}>
      <ScrollArea className="h-full min-h-0">
        <div className="flex flex-col gap-2 pb-3">
          <TransferList
            collapse={history}
            transfers={section.transfers}
            onCancel={onCancel}
            onCopyPath={onCopyPath}
            onOpen={onOpen}
            onReveal={onReveal}
            onRetry={onRetry}
          />
          {section.transfers.length > 0 && section.reports.length > 0 && <Separator />}
          <OperationReportList
            reports={section.reports}
            onCancelOperation={onCancelOperation}
            onRetryOperation={onRetryOperation}
          />
        </div>
      </ScrollArea>
    </TabsContent>
  );
}

interface OperationReportListProps extends TransferDrawerOperationActions {
  reports: OperationReport[];
}

export function OperationReportList({
  reports,
  onCancelOperation,
  onRetryOperation,
}: OperationReportListProps): ReactElement | null {
  if (reports.length === 0) {
    return null;
  }

  return (
    <div className="operation-report-list flex flex-col gap-2">
      {reports.map((report) => (
        <OperationReportItem
          key={report.id}
          report={report}
          onCancelOperation={onCancelOperation}
          onRetryOperation={onRetryOperation}
        />
      ))}
    </div>
  );
}
