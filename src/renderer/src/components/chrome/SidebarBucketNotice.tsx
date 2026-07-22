import { AlertTriangle, RefreshCw } from "lucide-react";
import type { ReactElement } from "react";
import type { ConnectionMetadata } from "../../../../shared/types.js";
import { Alert, AlertAction, AlertDescription, AlertTitle } from "../ui/alert.js";
import { Button } from "../ui/button.js";
import { Spinner } from "../ui/spinner.js";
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

  const isError = notice.kind === "error";

  return (
    <Alert
      aria-live={notice.ariaLive}
      className={notice.className}
      role={notice.role}
      variant={isError ? "destructive" : "default"}
    >
      {isError ? (
        <AlertTriangle aria-hidden="true" />
      ) : (
        <Spinner aria-hidden="true" aria-label={undefined} role="presentation" />
      )}
      {notice.title && <AlertTitle>{notice.title}</AlertTitle>}
      <AlertDescription>{notice.message}</AlertDescription>
      {notice.showRetry && activeConnection && (
        <AlertAction className="bucket-status-action">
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
