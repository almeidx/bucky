import { AlertTriangle, File } from "lucide-react";
import type { ReactElement } from "react";
import { Alert, AlertDescription, AlertTitle } from "#components/ui/alert";
import { Badge } from "#components/ui/badge";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemFooter,
  ItemHeader,
  ItemMedia,
  ItemTitle,
} from "#components/ui/item";
import type { HeadObjectDetails } from "../../../../../shared/types.js";
import { InspectorDetailsActions } from "./InspectorDetailsActions.js";
import { InspectorDetailsFieldList } from "./InspectorDetailsFieldList.js";
import { buildInspectorDetailsModel } from "./inspectorDetailsModel.js";
import type { InspectorActions } from "./inspectorTypes.js";

interface InspectorDetailsProps extends Pick<
  InspectorActions,
  | "onCopyBucket"
  | "onCopyRawKey"
  | "onCopyPublicUrl"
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
  onCopyPublicUrl,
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
      <div className="p-2">
        <Item size="xs" variant="muted">
          <ItemHeader>
            <ItemMedia variant="icon">
              <File />
            </ItemMedia>
            <ItemContent className="min-w-0">
              <ItemTitle className="max-w-full">
                <h2 className="truncate" data-inspector-retry-focus tabIndex={-1}>
                  {model.title}
                </h2>
              </ItemTitle>
              <ItemDescription className="line-clamp-1">{model.subtitle}</ItemDescription>
            </ItemContent>
            <ItemActions>
              <Badge variant="secondary">{model.kindLabel}</Badge>
            </ItemActions>
          </ItemHeader>
          <ItemFooter className="min-w-0">
            <InspectorDetailsActions
              previewPending={previewPending}
              onCopyBucket={onCopyBucket}
              onCopyRawKey={onCopyRawKey}
              onCopyPublicUrl={onCopyPublicUrl}
              onCopyS3Uri={onCopyS3Uri}
              onDelete={onDelete}
              onDownload={onDownload}
              onMetadata={onMetadata}
              onPresign={onPresign}
              onPreview={onPreview}
              onRename={onRename}
              onTags={onTags}
            />
          </ItemFooter>
        </Item>
      </div>
      {model.versioningWarning && (
        <div className="px-2 pb-2">
          <Alert>
            <AlertTriangle />
            <AlertTitle>Versioning notice</AlertTitle>
            <AlertDescription>{model.versioningWarning}</AlertDescription>
          </Alert>
        </div>
      )}
      <InspectorDetailsFieldList sections={model.sections} />
    </>
  );
}
