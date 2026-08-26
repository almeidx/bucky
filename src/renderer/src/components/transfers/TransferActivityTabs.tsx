import { Fragment, type ReactElement } from "react";
import type { TransferItem } from "../../../../shared/types.js";
import { Badge } from "../ui/badge.js";
import { Empty, EmptyHeader, EmptyTitle } from "../ui/empty.js";
import { ScrollArea } from "../ui/scroll-area.js";
import { Separator } from "../ui/separator.js";
import { TabsContent, TabsList, TabsTrigger } from "../ui/tabs.js";
import { OperationReportItem } from "./OperationReportItem.js";
import { TransferList } from "./TransferList.js";
import type {
  TransferActivitySection,
  TransferActivitySections,
  TransferActivityTab,
} from "./transferDrawerListState.js";
import type {
  TransferDrawerOperationActions,
  TransferDrawerTransferActions,
} from "./transferDrawerTypes.js";

interface TransferActivityPanelsProps
  extends TransferDrawerOperationActions, TransferDrawerTransferActions {
  connectionDisplayNames: ReadonlyMap<TransferItem["connectionId"], string>;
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
    <TabsList aria-label="Activity views" className="grid grid-cols-2">
      <TabsTrigger aria-label={activityTabLabel("Active", activeCount)} value="active">
        Active
        <Badge aria-hidden="true" variant="secondary">
          {compactActivityCount(activeCount)}
        </Badge>
      </TabsTrigger>
      <TabsTrigger aria-label={activityTabLabel("History", historyCount)} value="history">
        History
        <Badge aria-hidden="true" variant="secondary">
          {compactActivityCount(historyCount)}
        </Badge>
      </TabsTrigger>
    </TabsList>
  );
}

export function TransferActivityPanels({
  connectionDisplayNames,
  sections,
  pendingActionKeys,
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
        connectionDisplayNames={connectionDisplayNames}
        section={sections.active}
        pendingActionKeys={pendingActionKeys}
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
        connectionDisplayNames={connectionDisplayNames}
        section={sections.history}
        pendingActionKeys={pendingActionKeys}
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
  connectionDisplayNames: TransferActivityPanelsProps["connectionDisplayNames"];
  section: TransferActivitySection;
  value: TransferActivityTab;
}

function TransferActivityPanel({
  connectionDisplayNames,
  section,
  value,
  pendingActionKeys,
  onCancel,
  onCancelOperation,
  onCopyPath,
  onOpen,
  onReveal,
  onRetry,
  onRetryOperation,
}: TransferActivityPanelProps): ReactElement {
  const reports = section.groups.flatMap((group) => (group.report ? [group.report] : []));
  const reportIndexes = new Map(reports.map((report, index) => [report.id, index]));

  return (
    <TabsContent className="min-h-0 min-w-0 max-w-full overflow-hidden" value={value}>
      <ScrollArea className="h-full min-h-0 min-w-0 max-w-full">
        <div className="flex min-w-0 flex-col gap-2 pb-3">
          {section.groups.length === 0 ? (
            <TransferActivityEmpty
              title={value === "active" ? "Nothing active" : "No history yet"}
            />
          ) : (
            section.groups.map((group, index) => (
              <Fragment key={group.operationId}>
                {index > 0 && <Separator />}
                <div className="flex min-w-0 flex-col gap-2 [&_[data-slot=item-content]]:min-w-0 [&_[data-slot=item-description]]:min-w-0 [&_[data-slot=item-title]]:min-w-0 [&_[data-slot=item-title]]:max-w-full">
                  {group.report && (
                    <OperationReportItem
                      report={group.report}
                      reportCount={reports.length}
                      reportIndex={reportIndexes.get(group.report.id) ?? 0}
                      onCancelOperation={onCancelOperation}
                      onRetryOperation={onRetryOperation}
                    />
                  )}
                  <TransferList
                    connectionDisplayNames={connectionDisplayNames}
                    transfers={group.transfers}
                    pendingActionKeys={pendingActionKeys}
                    onCancel={onCancel}
                    onCopyPath={onCopyPath}
                    onOpen={onOpen}
                    onReveal={onReveal}
                    onRetry={onRetry}
                  />
                </div>
              </Fragment>
            ))
          )}
        </div>
      </ScrollArea>
    </TabsContent>
  );
}

export function TransferActivityEmpty({ title }: { title: string }): ReactElement {
  return (
    <Empty className="min-h-16 py-4">
      <EmptyHeader>
        <EmptyTitle>{title}</EmptyTitle>
      </EmptyHeader>
    </Empty>
  );
}

function compactActivityCount(count: number): string {
  return count > 99 ? "99+" : String(count);
}

function activityTabLabel(name: string, count: number): string {
  return `${name}, ${count} ${count === 1 ? "activity" : "activities"}`;
}
