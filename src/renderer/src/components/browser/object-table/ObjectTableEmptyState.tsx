import { RefreshCw } from "lucide-react";
import type { ReactElement } from "react";
import { AppButton } from "../../ui/AppButton.js";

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
        <AppButton
          aria-label={emptyRefreshLabel}
          className="empty-state-action"
          onClick={onRefresh}
          type="button"
        >
          <RefreshCw />
          {emptyRefreshLabel}
        </AppButton>
      )}
    </div>
  );
}
