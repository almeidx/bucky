import type { ReactElement } from "react";
import { ScrollArea } from "#components/ui/scroll-area";
import { cn } from "../../../lib/utils.js";
import type { HeadObjectDetails, ObjectRow } from "../../../../../shared/types.js";
import { Inspector } from "./Inspector.js";

interface InspectorPanelProps {
  bucket?: string;
  details?: HeadObjectDetails;
  inspectorOpen: boolean;
  previewPending: boolean;
  selectedRows: ObjectRow[];
  onCopyBucket(): void;
  onCopyKeys(): void;
  onCopyRawKey(): void;
  onCopyS3Uri(): void;
  onCopyUris(): void;
  onDelete(): void;
  onDownload(): void;
  onMetadata(): void;
  onPresign(): void;
  onPreview(): void;
  onRename(): void;
  onTags(): void;
}

// This is a persistent inline workspace region, not an overlay, so Sheet would change the
// interaction model. Its contents are composed from stock shadcn primitives.
export function InspectorPanel({
  bucket,
  details,
  inspectorOpen,
  previewPending,
  selectedRows,
  onCopyBucket,
  onCopyKeys,
  onCopyRawKey,
  onCopyS3Uri,
  onCopyUris,
  onDelete,
  onDownload,
  onMetadata,
  onPresign,
  onPreview,
  onRename,
  onTags,
}: InspectorPanelProps): ReactElement {
  return (
    <aside
      aria-hidden={inspectorOpen ? undefined : "true"}
      className={cn("inspector", !inspectorOpen && "collapsed")}
    >
      <ScrollArea className="inspector-scroll-area">
        <Inspector
          bucket={bucket}
          details={details}
          previewPending={previewPending}
          selectedRows={selectedRows}
          onPreview={onPreview}
          onDownload={onDownload}
          onDelete={onDelete}
          onRename={onRename}
          onTags={onTags}
          onMetadata={onMetadata}
          onPresign={onPresign}
          onCopyBucket={onCopyBucket}
          onCopyRawKey={onCopyRawKey}
          onCopyS3Uri={onCopyS3Uri}
          onCopyKeys={onCopyKeys}
          onCopyUris={onCopyUris}
        />
      </ScrollArea>
    </aside>
  );
}
