import { RefreshCw } from "lucide-react";
import type { ReactElement } from "react";
import { Button } from "#components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
} from "#components/ui/empty";
import { Spinner } from "#components/ui/spinner";

interface ObjectTableEmptyStateProps {
  canRefreshEmptyState: boolean;
  emptyRefreshLabel: string;
  loading: boolean;
  loadingStatus: string;
  onRefresh(): void;
}

export function ObjectTableEmptyState({
  canRefreshEmptyState,
  emptyRefreshLabel,
  loading,
  loadingStatus,
  onRefresh,
}: ObjectTableEmptyStateProps): ReactElement {
  return (
    <Empty className="min-h-[120px]">
      <EmptyHeader>
        {loading && (
          <EmptyMedia variant="icon">
            <Spinner />
          </EmptyMedia>
        )}
        <EmptyDescription>{loadingStatus}</EmptyDescription>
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
