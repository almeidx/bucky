import { AlertTriangle, RefreshCw } from "lucide-react";
import type { ReactElement } from "react";
import type { ConnectionMetadata } from "../../../../shared/types.js";
import { Alert, AlertAction, AlertDescription, AlertTitle } from "../ui/alert.js";
import { Button } from "../ui/button.js";
import type { SidebarBucketNoticeModel } from "./sidebarBucketNoticeModel.js";
import type { SidebarBucketActions } from "./sidebarTypes.js";

interface SidebarBucketNoticeProps extends Pick<SidebarBucketActions, "onRefreshBuckets"> {
  activeConnection?: ConnectionMetadata;
  notice?: SidebarBucketNoticeModel;
}

export function SidebarBucketNotice({
  activeConnection,
  notice,
  onRefreshBuckets,
}: SidebarBucketNoticeProps): ReactElement | null {
  if (!notice) {
    return null;
  }

  if (notice.kind === "loading") {
    return (
      <div aria-live={notice.ariaLive} className="px-2 py-1" role={notice.role}>
        <span className="shimmer">{notice.message}</span>
      </div>
    );
  }

  return (
    <Alert aria-live={notice.ariaLive} role={notice.role} variant="destructive">
      <AlertTriangle aria-hidden="true" />
      {notice.title && <AlertTitle>{notice.title}</AlertTitle>}
      <AlertDescription>{notice.message}</AlertDescription>
      {notice.showRetry && activeConnection && (
        <AlertAction>
          <Button
            aria-label="Retry bucket refresh"
            onClick={() => onRefreshBuckets(activeConnection)}
            size="sm"
            type="button"
            variant="secondary"
          >
            <RefreshCw data-icon="inline-start" />
            Retry
          </Button>
        </AlertAction>
      )}
    </Alert>
  );
}
