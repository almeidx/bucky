import { Download, Edit3, Trash2 } from "lucide-react";
import type { ReactElement } from "react";
import { Button } from "#components/ui/button";
import { ButtonGroup } from "#components/ui/button-group";
import { Tooltip, TooltipContent, TooltipTrigger } from "#components/ui/tooltip";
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
  return (
    <ButtonGroup aria-label="Selection actions" className="w-full">
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              aria-label="Download"
              className="flex-1"
              onClick={onDownload}
              size="icon"
              type="button"
            />
          }
        >
          <Download data-icon="inline-start" />
        </TooltipTrigger>
        <TooltipContent>Download</TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              aria-label="Rename or move"
              className="flex-1"
              onClick={onRename}
              size="icon"
              type="button"
              variant="outline"
            />
          }
        >
          <Edit3 data-icon="inline-start" />
        </TooltipTrigger>
        <TooltipContent>Rename or move</TooltipContent>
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
