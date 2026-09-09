import { TERMINAL_REPORT_LIMIT, TERMINAL_TRANSFER_LIMIT } from "../../../../shared/constants.js";
import { defaultRangeExtractor, useVirtualizer } from "@tanstack/react-virtual";
import {
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactElement,
} from "react";
import type { TransferItem } from "../../../../shared/types.js";
import { Badge } from "../ui/badge.js";
import { Empty, EmptyHeader, EmptyTitle } from "../ui/empty.js";
import { ScrollArea } from "../ui/scroll-area.js";
import { Separator } from "../ui/separator.js";
import { TabsContent, TabsList, TabsTrigger } from "../ui/tabs.js";
import { OperationReportItem } from "./OperationReportItem.js";
import { TransferList } from "./TransferList.js";
import type {
  TransferActivityGroup,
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
  onExportOperation,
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
        onExportOperation={onExportOperation}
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
        onExportOperation={onExportOperation}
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
  onExportOperation,
  onCopyPath,
  onOpen,
  onReveal,
  onRetry,
  onRetryOperation,
}: TransferActivityPanelProps): ReactElement {
  const { rows, reportCount } = useMemo(() => {
    const rows: ActivityRow[] = [];
    let reportCount = 0;
    for (const [groupIndex, group] of section.groups.entries()) {
      if (group.report) {
        rows.push({
          key: `report:${group.operationId}`,
          group,
          reportIndex: reportCount++,
          separator: groupIndex > 0,
        });
      }
      for (const [transferIndex, transfer] of group.transfers.entries()) {
        rows.push({
          key: `transfer:${transfer.id}`,
          group,
          transfer,
          separator: groupIndex > 0 && !group.report && transferIndex === 0,
        });
      }
    }
    return { rows, reportCount };
  }, [section]);
  const scrollAreaRef = useRef<HTMLDivElement>(null);
  const [focusedKey, setFocusedKey] = useState<string>();
  const [requestedFocus, setRequestedFocus] = useState<{ index: number; last: boolean }>();
  const focusedIndex = rows.findIndex((row) => row.key === focusedKey);
  const virtualized = rows.length > 40;
  const getItemKey = useCallback((index: number) => rows[index]?.key ?? index, [rows]);
  const virtualizer = useVirtualizer<HTMLDivElement, HTMLDivElement>({
    count: virtualized ? rows.length : 0,
    getItemKey,
    getScrollElement: () =>
      scrollAreaRef.current?.querySelector<HTMLDivElement>('[data-slot="scroll-area-viewport"]') ??
      null,
    estimateSize: () => 80,
    initialRect: { height: 240, width: 400 },
    overscan: 4,
    useFlushSync: false,
    measureElement: (element) => element.getBoundingClientRect().height || 80,
    rangeExtractor: useCallback(
      (range) => {
        const visible = defaultRangeExtractor(range);
        return focusedIndex < 0 || visible.includes(focusedIndex)
          ? visible
          : [...visible, focusedIndex].sort((left, right) => left - right);
      },
      [focusedIndex],
    ),
  });
  const visibleRows = virtualized
    ? virtualizer.getVirtualItems()
    : rows.map((row, index) => ({ index, key: row.key, start: 0 }));

  useLayoutEffect(() => {
    if (!requestedFocus) {
      return;
    }
    const row = scrollAreaRef.current?.querySelector<HTMLElement>(
      `[data-activity-index="${requestedFocus.index}"]`,
    );
    if (row) {
      const actions = activityRowActions(row);
      (requestedFocus.last ? (actions.at(-1) ?? row) : (actions[0] ?? row)).focus();
      setRequestedFocus(undefined);
    }
  }, [requestedFocus, visibleRows]);

  function handleKeyboardNavigation(event: KeyboardEvent<HTMLDivElement>): void {
    if (
      !virtualized ||
      event.key !== "Tab" ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      !(event.target instanceof HTMLElement)
    ) {
      return;
    }
    const row = event.target.closest<HTMLElement>("[data-activity-index]");
    if (!row || !scrollAreaRef.current?.contains(row)) {
      return;
    }
    const actions = activityRowActions(row);
    if (event.target !== (event.shiftKey ? actions[0] : actions.at(-1)) && event.target !== row) {
      return;
    }
    const nextIndex = Number(row.dataset.activityIndex) + (event.shiftKey ? -1 : 1);
    if (nextIndex < 0 || nextIndex >= rows.length) {
      return;
    }
    event.preventDefault();
    setFocusedKey(rows[nextIndex]?.key);
    setRequestedFocus({ index: nextIndex, last: event.shiftKey });
    virtualizer.scrollToIndex(nextIndex, { align: "auto" });
  }

  return (
    <TabsContent className="min-h-0 min-w-0 max-w-full overflow-hidden" value={value}>
      <ScrollArea
        className="h-full min-h-0 min-w-0 max-w-full"
        ref={scrollAreaRef}
        onFocusCapture={(event) => {
          const row = event.target.closest<HTMLElement>("[data-activity-index]");
          if (row && scrollAreaRef.current?.contains(row)) {
            setFocusedKey(rows[Number(row.dataset.activityIndex)]?.key);
          }
        }}
        onKeyDown={handleKeyboardNavigation}
      >
        <div
          className="relative flex min-w-0 flex-col gap-2 pb-3"
          style={virtualized ? { height: virtualizer.getTotalSize() } : undefined}
        >
          {rows.length === 0 ? (
            <TransferActivityEmpty
              title={value === "active" ? "Nothing active" : "No history yet"}
            />
          ) : (
            visibleRows.map((virtualRow) => {
              const row = rows[virtualRow.index]!;
              return (
                <div
                  className="flex min-w-0 flex-col gap-2 pb-2 [&_[data-slot=item-content]]:min-w-0 [&_[data-slot=item-description]]:min-w-0 [&_[data-slot=item-title]]:min-w-0 [&_[data-slot=item-title]]:max-w-full"
                  data-activity-index={virtualRow.index}
                  data-index={virtualRow.index}
                  key={virtualRow.key}
                  ref={virtualized ? virtualizer.measureElement : undefined}
                  style={
                    virtualized
                      ? {
                          position: "absolute",
                          top: 0,
                          left: 0,
                          width: "100%",
                          transform: `translateY(${virtualRow.start}px)`,
                        }
                      : undefined
                  }
                  tabIndex={-1}
                >
                  {row.separator && <Separator />}
                  {row.transfer ? (
                    <TransferList
                      connectionDisplayNames={connectionDisplayNames}
                      transfers={[row.transfer]}
                      pendingActionKeys={pendingActionKeys}
                      onCancel={onCancel}
                      onCopyPath={onCopyPath}
                      onOpen={onOpen}
                      onReveal={onReveal}
                      onRetry={onRetry}
                    />
                  ) : (
                    row.group.report && (
                      <OperationReportItem
                        report={row.group.report}
                        reportCount={reportCount}
                        reportIndex={row.reportIndex ?? 0}
                        onCancelOperation={onCancelOperation}
                        onExportOperation={onExportOperation}
                        onRetryOperation={onRetryOperation}
                      />
                    )
                  )}
                </div>
              );
            })
          )}
        </div>
        {value === "history" && (
          <p className="pb-3 text-xs text-muted-foreground">
            History keeps the latest {TERMINAL_TRANSFER_LIMIT} completed transfers and{" "}
            {TERMINAL_REPORT_LIMIT} reports. Partial downloads remain available for cleanup.
          </p>
        )}
      </ScrollArea>
    </TabsContent>
  );
}

interface ActivityRow {
  key: string;
  group: TransferActivityGroup;
  reportIndex?: number;
  separator: boolean;
  transfer?: TransferItem;
}

function activityRowActions(row: HTMLElement): HTMLElement[] {
  return [
    ...row.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], [tabindex="0"]'),
  ].filter((action) => !action.closest('[hidden], [aria-hidden="true"]'));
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
