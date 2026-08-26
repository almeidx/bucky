/* oxlint-disable jsx-a11y/prefer-tag-over-role -- ItemGroup is a composable ARIA list, so Item entries need matching listitem roles without invalid li/div nesting. */
import { ChevronDown, TerminalSquare } from "lucide-react";
import { Fragment, type ReactElement } from "react";
import { DescriptionList } from "#components/DescriptionList";
import { Button } from "../ui/button.js";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "../ui/collapsible.js";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "../ui/empty.js";
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemSeparator,
  ItemTitle,
} from "../ui/item.js";
import { ScrollArea } from "../ui/scroll-area.js";
import type { DiagnosticEntryModel } from "./diagnosticsPanelModel.js";

interface DiagnosticsEntriesListProps {
  entries: DiagnosticEntryModel[];
}

export function DiagnosticsEntriesList({ entries }: DiagnosticsEntriesListProps): ReactElement {
  return (
    <ScrollArea className="min-h-0 flex-1">
      <div className="flex min-h-full flex-col p-4 sm:p-6">
        <ItemGroup aria-label="Diagnostic entries">
          {entries.map((entry, index) => (
            <Fragment key={entry.id}>
              {index > 0 && <ItemSeparator />}
              <DiagnosticEntryItem entry={entry} />
            </Fragment>
          ))}
        </ItemGroup>
        {entries.length === 0 && (
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <TerminalSquare aria-hidden="true" />
              </EmptyMedia>
              <EmptyTitle>No diagnostics yet</EmptyTitle>
              <EmptyDescription>Warnings from this session will appear here.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        )}
      </div>
    </ScrollArea>
  );
}

function DiagnosticEntryItem({ entry }: { entry: DiagnosticEntryModel }): ReactElement {
  const hasDetails = entry.details.length > 0 || Boolean(entry.raw);

  return (
    <Item
      aria-label={entry.accessibleName}
      className="min-w-0"
      render={<article />}
      role="listitem"
      size="sm"
    >
      <ItemContent className="min-w-0 gap-2">
        <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <ItemTitle className="line-clamp-none">{entry.operationLabel}</ItemTitle>
          <time className="shrink-0 text-muted-foreground" dateTime={entry.at}>
            {entry.formattedAt}
          </time>
        </div>
        <ItemDescription className="line-clamp-none min-w-0 break-words">
          {entry.message}
        </ItemDescription>
        {hasDetails && (
          <Collapsible className="group/diagnostic-details">
            <CollapsibleTrigger
              aria-label={`Toggle details for ${entry.accessibleName}`}
              render={<Button size="sm" type="button" variant="ghost" />}
            >
              Details
              <ChevronDown
                className="transition-transform group-data-open/diagnostic-details:rotate-180"
                data-icon="inline-end"
              />
            </CollapsibleTrigger>
            <CollapsibleContent className="flex min-w-0 flex-col gap-3 pt-2">
              {entry.details.length > 0 && <DescriptionList items={entry.details} />}
              {entry.raw && (
                <pre className="max-h-40 min-w-0 overflow-auto whitespace-pre-wrap [overflow-wrap:anywhere]">
                  {entry.raw}
                </pre>
              )}
            </CollapsibleContent>
          </Collapsible>
        )}
      </ItemContent>
    </Item>
  );
}
