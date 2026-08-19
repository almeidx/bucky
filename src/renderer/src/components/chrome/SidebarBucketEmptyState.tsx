import { FolderSearch, Plus, RefreshCw } from "lucide-react";
import type { ReactElement } from "react";
import type { ConnectionMetadata } from "../../../../shared/types.js";
import { Button } from "../ui/button.js";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "../ui/empty.js";
import { focusBucketActionsTrigger } from "./sidebarBucketFocus.js";
import type { SidebarBucketActions } from "./sidebarTypes.js";

interface SidebarBucketEmptyStateProps extends Pick<
  SidebarBucketActions,
  "onAddManualBucket" | "onRefreshBuckets"
> {
  activeConnection: ConnectionMetadata;
}

export function SidebarBucketEmptyState({
  activeConnection,
  onAddManualBucket,
  onRefreshBuckets,
}: SidebarBucketEmptyStateProps): ReactElement {
  return (
    <Empty className="gap-3 px-2 py-4">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <FolderSearch />
        </EmptyMedia>
        <EmptyTitle>No buckets found</EmptyTitle>
        <EmptyDescription>If ListBuckets is unavailable, add a bucket by name.</EmptyDescription>
      </EmptyHeader>
      <EmptyContent className="flex-row flex-wrap justify-center">
        <Button
          onClick={() => {
            focusBucketActionsTrigger();
            onRefreshBuckets(activeConnection);
          }}
          size="sm"
          type="button"
          variant="outline"
        >
          <RefreshCw data-icon="inline-start" />
          Refresh
        </Button>
        <Button data-bucket-empty-action onClick={onAddManualBucket} size="sm" type="button">
          <Plus data-icon="inline-start" />
          Add manual bucket
        </Button>
      </EmptyContent>
    </Empty>
  );
}
