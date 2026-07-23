import { useState, type ReactElement } from "react";
import { Badge } from "../ui/badge.js";
import { ScrollArea } from "../ui/scroll-area.js";
import { Separator } from "../ui/separator.js";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../ui/tabs.js";
import { OperationReportList } from "./OperationReportList.js";
import { TransferList } from "./TransferList.js";
import {
  defaultTransferActivityTab,
  transferActivityEntryCount,
  transferActivityTabHasEntries,
  type TransferActivitySection,
  type TransferActivitySections,
  type TransferActivityTab,
} from "./transferDrawerListState.js";
import type {
  TransferDrawerOperationActions,
  TransferDrawerTransferActions,
} from "./transferDrawerTypes.js";

interface TransferActivityTabsProps
  extends TransferDrawerOperationActions, TransferDrawerTransferActions {
  sections: TransferActivitySections;
}

export function TransferActivityTabs({
  sections,
  onCancel,
  onCancelOperation,
  onCopyPath,
  onOpen,
  onReveal,
  onRetry,
  onRetryOperation,
}: TransferActivityTabsProps): ReactElement {
  const [preferredTab, setPreferredTab] = useState<TransferActivityTab>(() =>
    defaultTransferActivityTab(sections),
  );
  const selectedTab = transferActivityTabHasEntries(sections, preferredTab)
    ? preferredTab
    : defaultTransferActivityTab(sections);
  const activeCount = transferActivityEntryCount(sections.active);
  const historyCount = transferActivityEntryCount(sections.history);

  return (
    <Tabs
      className="min-h-0 gap-0"
      value={selectedTab}
      onValueChange={(value) => setPreferredTab(value as TransferActivityTab)}
    >
      <TabsList aria-label="Transfer activity" className="mx-2.5 mt-2.5">
        <TabsTrigger disabled={activeCount === 0} value="active">
          Active
          <Badge variant="secondary">{activeCount}</Badge>
        </TabsTrigger>
        <TabsTrigger disabled={historyCount === 0} value="history">
          History
          <Badge variant="secondary">{historyCount}</Badge>
        </TabsTrigger>
      </TabsList>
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
    </Tabs>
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
    <TabsContent className="pt-2" value={value}>
      <ScrollArea viewportClassName="max-h-[min(40vh,24rem)]">
        <div className="flex flex-col gap-2 px-2.5 pb-2.5">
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
