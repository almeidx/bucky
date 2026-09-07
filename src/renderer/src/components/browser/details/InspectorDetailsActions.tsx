import { Globe, KeyRound, Link } from "lucide-react";
import type { ReactElement } from "react";
import { Button } from "#components/ui/button";
import { ButtonGroup } from "#components/ui/button-group";
import { ItemActions } from "#components/ui/item";
import { Tooltip, TooltipContent, TooltipTrigger } from "#components/ui/tooltip";
import { InspectorDetailsPrimaryActions } from "./InspectorDetailsPrimaryActions.js";
import { InspectorDetailsSecondaryActions } from "./InspectorDetailsSecondaryActions.js";
import type { InspectorActions } from "./inspectorTypes.js";

interface InspectorDetailsActionsProps extends Pick<
  InspectorActions,
  | "onCopyPublicUrl"
  | "onCopyS3Uri"
  | "onCopyBucket"
  | "onCopyRawKey"
  | "onDelete"
  | "onDownload"
  | "onMetadata"
  | "onPresign"
  | "onPreview"
  | "onRename"
  | "onTags"
> {
  previewPending: boolean;
}

export function InspectorDetailsActions({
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
}: InspectorDetailsActionsProps): ReactElement {
  return (
    <ItemActions className="w-full min-w-0 flex-col items-stretch">
      <div className="flex min-w-0 gap-2">
        <InspectorDetailsPrimaryActions
          previewPending={previewPending}
          onDownload={onDownload}
          onPreview={onPreview}
        />
        <InspectorDetailsSecondaryActions
          onCopyBucket={onCopyBucket}
          onDelete={onDelete}
          onMetadata={onMetadata}
          onPresign={onPresign}
          onRename={onRename}
          onTags={onTags}
        />
      </div>
      <ButtonGroup aria-label="Copy object identity" className="w-full">
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                aria-label="Copy key"
                className="flex-1"
                onClick={onCopyRawKey}
                size="icon-sm"
                type="button"
                variant="outline"
              />
            }
          >
            <KeyRound data-icon="inline-start" />
          </TooltipTrigger>
          <TooltipContent>Copy key</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                aria-label="Copy public URL"
                className="flex-1"
                onClick={onCopyPublicUrl}
                size="icon-sm"
                type="button"
                variant="outline"
              />
            }
          >
            <Globe data-icon="inline-start" />
          </TooltipTrigger>
          <TooltipContent>Copy public URL</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                aria-label="Copy S3 URI"
                className="flex-1"
                onClick={onCopyS3Uri}
                size="icon-sm"
                type="button"
                variant="outline"
              />
            }
          >
            <Link data-icon="inline-start" />
          </TooltipTrigger>
          <TooltipContent>Copy S3 URI</TooltipContent>
        </Tooltip>
      </ButtonGroup>
    </ItemActions>
  );
}
