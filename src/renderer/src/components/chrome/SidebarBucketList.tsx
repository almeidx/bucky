import { Folder } from "lucide-react";
import type { ReactElement } from "react";
import { Button } from "#components/ui/button";
import type { BucketSummary } from "../../../../shared/types.js";
import type { SidebarBucketRowModel } from "./sidebarBucketRowModel.js";
import type { SidebarBucketActions } from "./sidebarTypes.js";

interface SidebarBucketListProps extends Pick<
  SidebarBucketActions,
  "onBucketAuxClick" | "onBucketContextMenu" | "onChooseBucket"
> {
  buckets: BucketSummary[];
  rows: SidebarBucketRowModel[];
}

export function SidebarBucketList({
  buckets,
  rows,
  onBucketAuxClick,
  onBucketContextMenu,
  onChooseBucket,
}: SidebarBucketListProps): ReactElement {
  return (
    <div className="bucket-list">
      {rows.map((bucket) => {
        const sourceBucket = buckets.find((item) => item.name === bucket.name);
        return sourceBucket ? (
          <Button
            aria-current={bucket.active ? "page" : undefined}
            aria-label={`Open bucket ${bucket.name}`}
            className={bucket.active ? "bucket active" : "bucket"}
            key={bucket.name}
            onAuxClick={(event) => onBucketAuxClick(bucket.name, event)}
            onClick={() => onChooseBucket(bucket.name)}
            onContextMenu={(event) => onBucketContextMenu(sourceBucket, event)}
            type="button"
            variant="outline"
          >
            <Folder data-icon="inline-start" />
            <span>
              <span>{bucket.name}</span>
              <small>{bucket.statusSummary}</small>
              {bucket.errorDetail && <small className="status-detail">{bucket.errorDetail}</small>}
            </span>
          </Button>
        ) : undefined;
      })}
    </div>
  );
}
