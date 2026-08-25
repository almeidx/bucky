import { Database, RefreshCw } from "lucide-react";
import { type ReactElement, useState } from "react";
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
  const [pendingActionLabel, setPendingActionLabel] = useState(emptyRefreshLabel);

  function refresh(): void {
    setPendingActionLabel(emptyRefreshLabel);
    onRefresh();
  }

  return (
    <Empty
      aria-atomic={emptyState.kind === "filtered" ? "true" : undefined}
      className="min-h-[120px]"
      role={emptyState.kind === "filtered" ? "status" : undefined}
    >
      <EmptyHeader>
        {loading ? (
          <EmptyMedia variant="icon">
            <Spinner aria-hidden="true" />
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
            aria-busy={loading}
            aria-label={loading ? pendingActionLabel : emptyRefreshLabel}
            className="aria-disabled:opacity-50"
            disabled={loading}
            focusableWhenDisabled
            onClick={refresh}
            size="lg"
            type="button"
            variant="outline"
          >
            {loading ? (
              <Spinner aria-hidden="true" data-icon="inline-start" />
            ) : (
              <RefreshCw data-icon="inline-start" />
            )}
            {loading ? "Refreshing objects" : emptyRefreshLabel}
          </Button>
        </EmptyContent>
      )}
    </Empty>
  );
}
