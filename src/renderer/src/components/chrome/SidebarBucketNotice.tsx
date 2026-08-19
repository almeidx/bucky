import { AlertTriangle, Plus, RefreshCw } from "lucide-react";
import type { ReactElement } from "react";
import type { ConnectionMetadata } from "../../../../shared/types.js";
import { Alert, AlertDescription, AlertTitle } from "../ui/alert.js";
import { Button } from "../ui/button.js";
import { Spinner } from "../ui/spinner.js";
import { focusBucketActionsTrigger } from "./sidebarBucketFocus.js";
import type { SidebarBucketNoticeModel } from "./sidebarBucketNoticeModel.js";
import type { SidebarBucketActions } from "./sidebarTypes.js";

interface SidebarBucketNoticeProps extends Pick<
  SidebarBucketActions,
  "onAddManualBucket" | "onRefreshBuckets"
> {
  activeConnection?: ConnectionMetadata;
  notice?: SidebarBucketNoticeModel;
}

export function SidebarBucketNotice({
  activeConnection,
  notice,
  onAddManualBucket,
  onRefreshBuckets,
}: SidebarBucketNoticeProps): ReactElement | null {
  if (!notice) {
    return null;
  }

  if (notice.kind === "loading") {
    return (
      <output className="flex items-center gap-1.5 px-2 py-1">
        {notice.refreshing && <Spinner aria-hidden="true" />}
        <span className={notice.refreshing ? undefined : "shimmer"}>{notice.message}</span>
      </output>
    );
  }

  return (
    <Alert variant="destructive">
      <AlertTriangle aria-hidden="true" />
      {notice.title && <AlertTitle>{notice.title}</AlertTitle>}
      <AlertDescription>
        <span className="block">{notice.message}</span>
        {notice.recovery && <span className="block">{notice.recovery}</span>}
      </AlertDescription>
      {notice.showRetry && activeConnection && (
        <div className="col-span-full mt-1 flex flex-wrap gap-1">
          <Button
            aria-label="Retry bucket refresh"
            onClick={() => {
              focusBucketActionsTrigger();
              onRefreshBuckets(activeConnection);
            }}
            size="sm"
            type="button"
            variant="secondary"
          >
            <RefreshCw data-icon="inline-start" />
            Retry
          </Button>
          <Button onClick={onAddManualBucket} size="sm" type="button" variant="outline">
            <Plus data-icon="inline-start" />
            Add manual bucket
          </Button>
        </div>
      )}
    </Alert>
  );
}
