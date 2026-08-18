import { Circle, CircleCheck, CircleSlash } from "lucide-react";
import type { ReactElement, Ref } from "react";
import { Badge } from "#components/ui/badge";
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "#components/ui/item";
import type { ConnectionImportCandidateRowModel } from "./connectionImportSectionModel.js";

interface ConnectionImportCandidateListProps {
  disabled: boolean;
  rows: readonly ConnectionImportCandidateRowModel[];
  selectedCandidateId?: string;
  selectedCandidateRef?: Ref<HTMLButtonElement>;
  onSelectCandidate(candidateId: string): void;
}

export function ConnectionImportCandidateList({
  disabled,
  rows,
  selectedCandidateId,
  selectedCandidateRef,
  onSelectCandidate,
}: ConnectionImportCandidateListProps): ReactElement | null {
  if (rows.length === 0) {
    return null;
  }

  return (
    <ItemGroup aria-label="Detected profiles">
      {rows.map((candidate) => {
        const selected = candidate.id === selectedCandidateId;
        const SelectionIcon = !candidate.available ? CircleSlash : selected ? CircleCheck : Circle;
        return (
          <Item
            aria-disabled={disabled || !candidate.available}
            aria-label={candidate.ariaLabel}
            aria-pressed={selected}
            className="min-w-0 justify-start text-left"
            key={candidate.id}
            onClick={() => {
              if (!disabled && candidate.available) {
                onSelectCandidate(candidate.id);
              }
            }}
            render={
              <button
                aria-label={candidate.ariaLabel}
                disabled={disabled || !candidate.available}
                ref={selected ? selectedCandidateRef : undefined}
                type="button"
              />
            }
            size="sm"
            variant={selected ? "muted" : "outline"}
          >
            <ItemMedia variant="icon">
              <SelectionIcon aria-hidden="true" />
            </ItemMedia>
            <ItemContent className="min-w-0">
              <ItemTitle className="max-w-full break-all">{candidate.title}</ItemTitle>
              <ItemDescription className="flex flex-wrap items-center gap-1">
                <Badge variant="secondary">{candidate.sourceLabel}</Badge>
                <Badge variant="outline">{candidate.providerLabel}</Badge>
                <span>{candidate.credentialLabel}</span>
              </ItemDescription>
              {candidate.unavailableReason && (
                <ItemDescription>{candidate.unavailableReason}</ItemDescription>
              )}
            </ItemContent>
            {selected && <span className="sr-only">Selected</span>}
          </Item>
        );
      })}
    </ItemGroup>
  );
}
