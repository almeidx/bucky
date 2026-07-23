import type { ReactElement } from "react";
import { Button } from "#components/ui/button";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemTitle,
} from "#components/ui/item";
import { ScrollArea } from "#components/ui/scroll-area";
import { Spinner } from "#components/ui/spinner";
import type { ConnectionImportCandidateRowModel } from "./connectionImportSectionModel.js";

interface ConnectionImportCandidateListProps {
  rows: readonly ConnectionImportCandidateRowModel[];
  onImportCandidate(candidateId: string): void;
}

export function ConnectionImportCandidateList({
  rows,
  onImportCandidate,
}: ConnectionImportCandidateListProps): ReactElement | null {
  if (rows.length === 0) {
    return null;
  }

  return (
    <ScrollArea className="max-h-36">
      <ItemGroup aria-label="Importable connections">
        {rows.map((candidate) => (
          <Item key={candidate.id} render={<li />} size="sm" variant="outline">
            <ItemContent>
              <ItemTitle>{candidate.title}</ItemTitle>
              <ItemDescription>{candidate.subtitle}</ItemDescription>
            </ItemContent>
            <ItemActions>
              <Button
                aria-label={candidate.ariaLabel}
                disabled={candidate.disabled}
                onClick={() => onImportCandidate(candidate.id)}
                size="sm"
                type="button"
                variant="outline"
              >
                {candidate.disabled && <Spinner data-icon="inline-start" />}
                {candidate.disabled ? "Importing" : "Import"}
              </Button>
            </ItemActions>
          </Item>
        ))}
      </ItemGroup>
    </ScrollArea>
  );
}
