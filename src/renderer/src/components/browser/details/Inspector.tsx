import { AlertCircle, Info, RefreshCw } from "lucide-react";
import { useLayoutEffect, useRef, type ReactElement } from "react";
import type { ConnectionId, HeadObjectDetails, ObjectRow } from "../../../../../shared/types.js";
import type { ObjectDetailsRequestState } from "../../../state/requestLifecycleStore.js";
import { Alert, AlertAction, AlertDescription, AlertTitle } from "../../ui/alert.js";
import { Button } from "../../ui/button.js";
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle } from "../../ui/empty.js";
import { Skeleton } from "../../ui/skeleton.js";
import { SelectionInspector } from "../selection/SelectionInspector.js";
import { InspectorDetails } from "./InspectorDetails.js";
import { buildInspectorSelectionModel } from "./inspectorSelectionModel.js";
import type { InspectorActions } from "./inspectorTypes.js";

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
  const inspectorBodyRef = useRef<HTMLDivElement>(null);
  const retryFocus = useRef<{ key: string; loadingFocused: boolean } | undefined>(undefined);
  const model = buildInspectorSelectionModel({
    bucket: props.bucket,
    connectionId: props.connectionId,
    details: props.details,
    request: props.request,
    selectedRows: props.selectedRows,
  });

  useLayoutEffect(() => {
    const requested = retryFocus.current;
    if (!requested) {
      return;
    }
    const renderedKey =
      model.kind === "details"
        ? model.details.key
        : model.kind === "loading" || model.kind === "error"
          ? model.key
          : undefined;
    if (requested.key !== renderedKey) {
      retryFocus.current = undefined;
      return;
    }
    if (model.kind === "loading" && requested.loadingFocused) {
      return;
    }
    const target = inspectorBodyRef.current?.querySelector<HTMLElement>(
      "[data-inspector-retry-focus]",
    );
    if (!target) {
      return;
    }
    target.focus({ preventScroll: true });
    if (model.kind === "loading") {
      requested.loadingFocused = true;
    } else {
      retryFocus.current = undefined;
    }
  }, [model]);

  if (model.kind === "empty") {
    return (
      <Empty className="min-h-[120px]">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <Info />
          </EmptyMedia>
          <EmptyTitle>Select an object</EmptyTitle>
        </EmptyHeader>
      </Empty>
    );
  }

  return (
    <div ref={inspectorBodyRef} className="inspector-body">
      {model.kind === "details" ? (
        <InspectorDetails
          details={model.details}
          previewPending={props.previewPending}
          onCopyBucket={props.onCopyBucket}
          onCopyRawKey={props.onCopyRawKey}
          onCopyPublicUrl={props.onCopyPublicUrl}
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
          onCalculateSize={props.onCalculateSize}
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
          onRetry={(key) => {
            retryFocus.current = { key, loadingFocused: false };
            props.onRetryDetails(key);
          }}
        />
      ) : (
        <InspectorLoadingState objectKey={model.key} />
      )}
    </div>
  );
}

interface InspectorErrorStateProps {
  message: string;
  objectKey: string;
  onRetry(objectKey: string): void;
}

function InspectorErrorState({
  message,
  objectKey,
  onRetry,
}: InspectorErrorStateProps): ReactElement {
  return (
    <div className="p-4">
      <Alert variant="destructive">
        <AlertCircle />
        <AlertTitle>Object details unavailable</AlertTitle>
        <AlertDescription>{message}</AlertDescription>
        <AlertAction>
          <Button
            aria-label={`Retry loading details for ${objectKey}`}
            data-inspector-retry-focus
            onClick={() => onRetry(objectKey)}
            size="xs"
            type="button"
            variant="outline"
          >
            <RefreshCw data-icon="inline-start" />
            Retry
          </Button>
        </AlertAction>
      </Alert>
    </div>
  );
}

interface InspectorLoadingStateProps {
  objectKey: string;
}

function InspectorLoadingState({ objectKey }: InspectorLoadingStateProps): ReactElement {
  return (
    <output
      aria-label={`Loading details for ${objectKey}`}
      aria-live="polite"
      className="flex flex-col gap-3 p-4"
      data-inspector-retry-focus
      tabIndex={-1}
    >
      <div className="flex items-center gap-3">
        <Skeleton className="size-9 shrink-0" />
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <Skeleton className="h-3 w-3/4" />
          <Skeleton className="h-3 w-1/2" />
        </div>
      </div>
      <Skeleton className="h-7 w-full" />
      <Skeleton className="h-24 w-full" />
      <Skeleton className="h-16 w-full" />
    </output>
  );
}
