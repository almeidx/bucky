/* oxlint-disable jsx-a11y/prefer-tag-over-role -- ItemGroup is a composable ARIA list, so Item entries need matching listitem roles without invalid li/div nesting. */
import { TerminalSquare } from "lucide-react";
import { Fragment, type ReactElement } from "react";
import { DescriptionList } from "#components/DescriptionList";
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
      <div className="p-6">
        <ItemGroup aria-label="Diagnostic entries">
          {entries.map((entry, index) => (
            <Fragment key={entry.id}>
              {index > 0 && <ItemSeparator />}
              <Item aria-label={entry.operation} render={<article />} role="listitem" size="sm">
                <ItemContent>
                  <ItemTitle>{entry.operation}</ItemTitle>
                  <ItemDescription className="line-clamp-none break-words">
                    {entry.message}
                  </ItemDescription>
                  <DescriptionList items={entry.details} />
                  {entry.raw && (
                    <ScrollArea className="h-30">
                      <pre className="break-all whitespace-pre-wrap">{entry.raw}</pre>
                    </ScrollArea>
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
      </div>
    </ScrollArea>
  );
}
