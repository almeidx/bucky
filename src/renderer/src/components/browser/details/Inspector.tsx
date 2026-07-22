import { Info } from "lucide-react";
import type { ReactElement } from "react";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "#components/ui/empty";
import type { HeadObjectDetails, ObjectRow } from "../../../../../shared/types.js";
import { InspectorDetails } from "./InspectorDetails.js";
import type { InspectorActions } from "./inspectorTypes.js";
import { SelectionInspector } from "../selection/SelectionInspector.js";

export interface InspectorProps extends InspectorActions {
  bucket?: string;
  details?: HeadObjectDetails;
  previewPending: boolean;
  selectedRows: ObjectRow[];
}

export function Inspector(props: InspectorProps): ReactElement {
  if (!props.details && props.selectedRows.length === 0) {
    return (
      <Empty className="empty-inspector">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <Info />
          </EmptyMedia>
          <EmptyTitle>Select an object</EmptyTitle>
          <EmptyDescription>Object details will appear here.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }
  const details = props.selectedRows.length <= 1 ? props.details : undefined;
  return (
    <div className="inspector-body">
      {details ? (
        <InspectorDetails
          details={details}
          previewPending={props.previewPending}
          onCopyBucket={props.onCopyBucket}
          onCopyRawKey={props.onCopyRawKey}
          onCopyS3Uri={props.onCopyS3Uri}
          onDelete={props.onDelete}
          onDownload={props.onDownload}
          onMetadata={props.onMetadata}
          onPresign={props.onPresign}
          onPreview={props.onPreview}
          onRename={props.onRename}
          onTags={props.onTags}
        />
      ) : (
        <SelectionInspector
          bucket={props.bucket}
          rows={props.selectedRows}
          onCopyBucket={props.onCopyBucket}
          onCopyKeys={props.onCopyKeys}
          onCopyUris={props.onCopyUris}
          onDelete={props.onDelete}
          onDownload={props.onDownload}
          onRename={props.onRename}
        />
      )}
    </div>
  );
}
