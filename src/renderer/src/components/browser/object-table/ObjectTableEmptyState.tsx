import { RefreshCw } from "lucide-react";
import type { ReactElement } from "react";
import { Button } from "#components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader } from "#components/ui/empty";

interface ObjectTableEmptyStateProps {
  canRefreshEmptyState: boolean;
  emptyRefreshLabel: string;
  loadingStatus: string;
  onRefresh(): void;
}

export function ObjectTableEmptyState({
  canRefreshEmptyState,
  emptyRefreshLabel,
  loadingStatus,
  onRefresh,
}: ObjectTableEmptyStateProps): ReactElement {
  return (
    <Empty className="min-h-[120px] gap-2.5 p-0">
      <EmptyHeader>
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
