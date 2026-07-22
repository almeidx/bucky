/* oxlint-disable jsx-a11y/prefer-tag-over-role -- ItemGroup is a composable ARIA list, so Item entries need matching listitem roles without invalid li/div nesting. */
import { TerminalSquare } from "lucide-react";
import { Fragment, type ReactElement } from "react";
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
      <ItemGroup aria-label="Diagnostic entries" className="gap-0 p-3">
        {entries.map((entry, index) => (
          <Fragment key={entry.id}>
            {index > 0 && <ItemSeparator />}
            <Item render={<article />} role="listitem" size="sm">
              <ItemContent>
                <ItemTitle>{entry.operation}</ItemTitle>
                <ItemDescription className="line-clamp-none break-words">
                  {entry.message}
                </ItemDescription>
                <dl className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-2 gap-y-1">
                  {entry.details.map((detail) => (
                    <Fragment key={detail.label}>
                      <dt className="text-muted-foreground">{detail.label}</dt>
                      <dd className="min-w-0 break-all">{detail.value}</dd>
                    </Fragment>
                  ))}
                </dl>
                {entry.raw && (
                  <pre className="max-h-30 overflow-auto rounded-md bg-muted p-2 whitespace-pre-wrap">
                    {entry.raw}
                  </pre>
                )}
              </ItemContent>
            </Item>
          </Fragment>
        ))}
      </ItemGroup>
      {entries.length === 0 && (
        <Empty className="min-h-64">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <TerminalSquare aria-hidden="true" />
            </EmptyMedia>
            <EmptyTitle>No diagnostics yet</EmptyTitle>
            <EmptyDescription>
              Runtime warnings and provider request details will appear here.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}
    </ScrollArea>
  );
}
