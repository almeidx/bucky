import { FolderSearch, Plus, RefreshCw } from "lucide-react";
import type { ReactElement } from "react";
import type { ConnectionMetadata } from "../../../../../shared/types.js";
import { refreshBuckets } from "../../../app/bucketList.js";
import { Button } from "../../../components/ui/button.js";
import {
	Empty,
	EmptyContent,
	EmptyDescription,
	EmptyHeader,
	EmptyMedia,
	EmptyTitle,
} from "../../../components/ui/empty.js";
import { closeOverlayNavigation } from "../../../state/overlayNavigationStore.js";
import { openManualBucketDialog } from "../manual/manualBucket.js";
import { focusBucketActionsTrigger } from "./sidebarBucketFocus.js";

interface SidebarBucketEmptyStateProps {
	activeConnection: ConnectionMetadata;
}

export function SidebarBucketEmptyState({ activeConnection }: SidebarBucketEmptyStateProps): ReactElement {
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
						void refreshBuckets(activeConnection);
					}}
					size="sm"
					type="button"
					variant="outline"
				>
					<RefreshCw data-icon="inline-start" />
					Refresh
				</Button>
				<Button
					data-bucket-empty-action
					onClick={() => {
						closeOverlayNavigation();
						openManualBucketDialog("sidebar");
					}}
					size="sm"
					type="button"
				>
					<Plus data-icon="inline-start" />
					Add manual bucket
				</Button>
			</EmptyContent>
		</Empty>
	);
}
