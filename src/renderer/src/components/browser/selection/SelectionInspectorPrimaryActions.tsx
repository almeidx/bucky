import { Download, Edit3, Trash2 } from "lucide-react";
import type { ReactElement } from "react";
import { Button } from "#components/ui/button";
import { ButtonGroup } from "#components/ui/button-group";
import { Spinner } from "#components/ui/spinner";
import { Tooltip, TooltipContent, TooltipTrigger } from "#components/ui/tooltip";
import { useDownloadAttempt } from "../../../state/requestLifecycleStore.js";
import { rememberObjectOperationReturnFocus } from "../../dialogs/dialogReturnFocus.js";
import type { InspectorActions } from "../details/inspectorTypes.js";

interface SelectionInspectorPrimaryActionsProps extends Pick<
  InspectorActions,
  "onDelete" | "onDownload" | "onRename"
> {}

export function SelectionInspectorPrimaryActions({
  onDelete,
  onDownload,
  onRename,
}: SelectionInspectorPrimaryActionsProps): ReactElement {
  const downloadPending = Boolean(useDownloadAttempt());
  return (
    <ButtonGroup aria-label="Selection actions" className="w-full">
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              aria-label={downloadPending ? "Preparing download" : "Download"}
              className="flex-1"
              disabled={downloadPending}
              onClick={onDownload}
              size="icon"
              type="button"
            />
          }
        >
          {downloadPending ? (
            <Spinner aria-hidden="true" data-icon="inline-start" />
          ) : (
            <Download data-icon="inline-start" />
          )}
        </TooltipTrigger>
        <TooltipContent>{downloadPending ? "Preparing download" : "Download"}</TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              aria-label="Move selection"
              className="flex-1"
              onClick={(event) => {
                rememberObjectOperationReturnFocus(event.currentTarget);
                onRename();
              }}
              size="icon"
              type="button"
              variant="outline"
            />
          }
        >
          <Edit3 data-icon="inline-start" />
        </TooltipTrigger>
        <TooltipContent>Move selection</TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              aria-label="Delete"
              className="flex-1"
              onClick={onDelete}
              size="icon"
              type="button"
              variant="destructive"
            />
          }
        >
          <Trash2 data-icon="inline-start" />
        </TooltipTrigger>
        <TooltipContent>Delete</TooltipContent>
      </Tooltip>
    </ButtonGroup>
  );
}
