import { Info } from "lucide-react";
import type { ReactElement } from "react";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "#components/ui/empty";
import type { ConnectionId, HeadObjectDetails, ObjectRow } from "../../../../../shared/types.js";
import type { ObjectDetailsRequestState } from "../../../state/requestLifecycleStore.js";
import { InspectorDetails } from "./InspectorDetails.js";
import { InspectorErrorState } from "./InspectorErrorState.js";
import { InspectorLoadingState } from "./InspectorLoadingState.js";
import { buildInspectorSelectionModel } from "./inspectorSelectionModel.js";
import type { InspectorActions } from "./inspectorTypes.js";
import { SelectionInspector } from "../selection/SelectionInspector.js";

export interface InspectorProps extends InspectorActions {
  bucket?: string;
  connectionId?: ConnectionId;
  details?: HeadObjectDetails;
  previewPending: boolean;
  request?: ObjectDetailsRequestState;
  selectedRows: ObjectRow[];
  onRetryDetails(key: string): void;
}

export function Inspector(props: InspectorProps): ReactElement {
  const model = buildInspectorSelectionModel({
    bucket: props.bucket,
    connectionId: props.connectionId,
    details: props.details,
    request: props.request,
    selectedRows: props.selectedRows,
  });

  if (model.kind === "empty") {
    return (
      <Empty className="min-h-[120px]">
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

  return (
    <div className="inspector-body">
      {model.kind === "details" ? (
        <InspectorDetails
          details={model.details}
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
      ) : model.kind === "selection" ? (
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
      ) : model.kind === "error" ? (
        <InspectorErrorState
          message={model.message}
          objectKey={model.key}
          onRetry={props.onRetryDetails}
        />
      ) : (
        <InspectorLoadingState objectKey={model.key} />
      )}
    </div>
  );
}
