import { RefreshCw } from "lucide-react";
import type { ReactElement } from "react";
import { Button } from "#components/ui/button";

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
    <div className="empty-state">
      <span>{loadingStatus}</span>
      {canRefreshEmptyState && (
        <Button
          aria-label={emptyRefreshLabel}
          className="empty-state-action"
          onClick={onRefresh}
          type="button"
          variant="outline"
        >
          <RefreshCw data-icon="inline-start" />
          {emptyRefreshLabel}
        </Button>
      )}
    </div>
  );
}
