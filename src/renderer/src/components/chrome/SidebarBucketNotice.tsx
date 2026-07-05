import { AlertTriangle, Loader2, RefreshCw } from "lucide-react";
import type { ReactElement } from "react";
import type { ConnectionMetadata } from "../../../../shared/types.js";
import { AppButton } from "../ui/AppButton.js";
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

  return (
    <div aria-live={notice.ariaLive} className={notice.className} role={notice.role}>
      {notice.kind === "loading" ? <Loader2 className="spin" /> : <AlertTriangle />}
      <span className="bucket-status-copy">
        {notice.title && <strong>{notice.title}</strong>}
        <span>{notice.message}</span>
      </span>
      {notice.showRetry && activeConnection && (
        <AppButton
          aria-label="Retry bucket refresh"
          className="bucket-status-action"
          onClick={() => onRefreshBuckets(activeConnection)}
          variant="secondary"
        >
          <RefreshCw />
          Retry
        </AppButton>
      )}
    </div>
  );
}
