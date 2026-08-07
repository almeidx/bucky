import { Database, RefreshCw } from "lucide-react";
import type { ReactElement } from "react";
import { Button } from "#components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "#components/ui/empty";
import { Spinner } from "#components/ui/spinner";
import type { BrowserEmptyStateModel } from "../shell/browserViewEmptyState.js";

interface ObjectTableEmptyStateProps {
  canRefreshEmptyState: boolean;
  emptyState: BrowserEmptyStateModel;
  emptyRefreshLabel: string;
  loading: boolean;
  onRefresh(): void;
}

export function ObjectTableEmptyState({
  canRefreshEmptyState,
  emptyState,
  emptyRefreshLabel,
  loading,
  onRefresh,
}: ObjectTableEmptyStateProps): ReactElement {
  return (
    <Empty className="min-h-[120px]">
      <EmptyHeader>
        {loading ? (
          <EmptyMedia variant="icon">
            <Spinner aria-label="Loading objects" />
          </EmptyMedia>
        ) : emptyState.kind === "unbound" ? (
          <EmptyMedia variant="icon">
            <Database aria-hidden="true" />
          </EmptyMedia>
        ) : null}
        {loading ? (
          <EmptyTitle>Loading objects</EmptyTitle>
        ) : (
          emptyState.kind !== "prefix" && <EmptyTitle>{emptyState.title}</EmptyTitle>
        )}
        <EmptyDescription>{emptyState.description}</EmptyDescription>
      </EmptyHeader>
      {canRefreshEmptyState && (
        <EmptyContent>
          <Button
            aria-label={emptyRefreshLabel}
            onClick={onRefresh}
            size="lg"
            type="button"
            variant="outline"
          >
            <RefreshCw data-icon="inline-start" />
            {emptyRefreshLabel}
          </Button>
        </EmptyContent>
      )}
    </Empty>
  );
}
