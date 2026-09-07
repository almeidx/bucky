import type { ReactElement } from "react";
import { ScrollArea } from "#components/ui/scroll-area";
import { cn } from "../../../lib/utils.js";
import type { ConnectionId, ObjectRow } from "../../../../../shared/types.js";
import { useInspectorDetails } from "../../../state/objectDetailsStore.js";
import {
  useObjectDetailsRequest,
  usePreviewPending,
} from "../../../state/requestLifecycleStore.js";
import { Inspector } from "./Inspector.js";

interface InspectorPanelProps {
  bucket?: string;
  connectionId?: ConnectionId;
  inspectorOpen: boolean;
  selectedRows: ObjectRow[];
  onCalculateSize(): void;
  onCopyBucket(): void;
  onCopyKeys(): void;
  onCopyRawKey(): void;
  onCopyPublicUrl(): void;
  onCopyS3Uri(): void;
  onCopyUris(): void;
  onDelete(): void;
  onDownload(): void;
  onMetadata(): void;
  onPresign(): void;
  onPreview(): void;
  onRename(): void;
  onRetryDetails(key: string): void;
  onTags(): void;
}

// This is a persistent inline workspace region, not an overlay, so Sheet would change the
// interaction model. Its contents are composed from stock shadcn primitives.
export function InspectorPanel({
  bucket,
  connectionId,
  inspectorOpen,
  selectedRows,
  onCalculateSize,
  onCopyBucket,
  onCopyKeys,
  onCopyRawKey,
  onCopyPublicUrl,
  onCopyS3Uri,
  onCopyUris,
  onDelete,
  onDownload,
  onMetadata,
  onPresign,
  onPreview,
  onRename,
  onRetryDetails,
  onTags,
}: InspectorPanelProps): ReactElement {
  const details = useInspectorDetails();
  const request = useObjectDetailsRequest();
  const previewPending = usePreviewPending();

  return (
    <aside
      aria-label="Inspector"
      aria-hidden={inspectorOpen ? undefined : "true"}
      className={cn("inspector bg-muted/50", !inspectorOpen && "collapsed")}
      data-object-shortcut-scope
    >
      <ScrollArea className="inspector-scroll-area">
        <Inspector
          bucket={bucket}
          connectionId={connectionId}
          details={details}
          previewPending={previewPending}
          request={request}
          selectedRows={selectedRows}
          onCalculateSize={onCalculateSize}
          onPreview={onPreview}
          onDownload={onDownload}
          onDelete={onDelete}
          onRename={onRename}
          onRetryDetails={onRetryDetails}
          onTags={onTags}
          onMetadata={onMetadata}
          onPresign={onPresign}
          onCopyBucket={onCopyBucket}
          onCopyRawKey={onCopyRawKey}
          onCopyPublicUrl={onCopyPublicUrl}
          onCopyS3Uri={onCopyS3Uri}
          onCopyKeys={onCopyKeys}
          onCopyUris={onCopyUris}
        />
      </ScrollArea>
    </aside>
  );
}
