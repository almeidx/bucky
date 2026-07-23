import { AlertTriangle, File } from "lucide-react";
import type { ReactElement } from "react";
import { Alert, AlertDescription, AlertTitle } from "#components/ui/alert";
import { Badge } from "#components/ui/badge";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from "#components/ui/item";
import { Separator } from "#components/ui/separator";
import type { HeadObjectDetails } from "../../../../../shared/types.js";
import { InspectorDetailsActions } from "./InspectorDetailsActions.js";
import { InspectorDetailsFieldList } from "./InspectorDetailsFieldList.js";
import { buildInspectorDetailsModel } from "./inspectorDetailsModel.js";
import type { InspectorActions } from "./inspectorTypes.js";

interface InspectorDetailsProps extends Pick<
  InspectorActions,
  | "onCopyBucket"
  | "onCopyRawKey"
  | "onCopyS3Uri"
  | "onDelete"
  | "onDownload"
  | "onMetadata"
  | "onPresign"
  | "onPreview"
  | "onRename"
  | "onTags"
> {
  details: HeadObjectDetails;
  previewPending: boolean;
}

export function InspectorDetails({
  details,
  previewPending,
  onCopyBucket,
  onCopyRawKey,
  onCopyS3Uri,
  onDelete,
  onDownload,
  onMetadata,
  onPresign,
  onPreview,
  onRename,
  onTags,
}: InspectorDetailsProps): ReactElement {
  const model = buildInspectorDetailsModel(details);

  return (
    <>
      <div className="p-4">
        <Item size="sm" variant="muted">
          <ItemMedia variant="icon">
            <File />
          </ItemMedia>
          <ItemContent className="min-w-0">
            <ItemTitle className="max-w-full">
              <h2 className="truncate">{model.title}</h2>
            </ItemTitle>
            <ItemDescription className="line-clamp-1">{model.subtitle}</ItemDescription>
          </ItemContent>
          <ItemActions>
            <Badge variant="secondary">{model.kindLabel}</Badge>
          </ItemActions>
        </Item>
      </div>
      <Separator />
      <InspectorDetailsActions
        previewPending={previewPending}
        onCopyBucket={onCopyBucket}
        onCopyRawKey={onCopyRawKey}
        onCopyS3Uri={onCopyS3Uri}
        onDelete={onDelete}
        onDownload={onDownload}
        onMetadata={onMetadata}
        onPresign={onPresign}
        onPreview={onPreview}
        onRename={onRename}
        onTags={onTags}
      />
      <InspectorDetailsFieldList sections={model.sections} />
      {model.versioningWarning && (
        <div className="p-4">
          <Alert>
            <AlertTriangle />
            <AlertTitle>Versioning notice</AlertTitle>
            <AlertDescription>{model.versioningWarning}</AlertDescription>
          </Alert>
        </div>
      )}
    </>
  );
}
