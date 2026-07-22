import { Download, Edit3, Trash2 } from "lucide-react";
import type { ReactElement } from "react";
import { Button } from "#components/ui/button";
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
    <div className="inspector-actions">
      <Tooltip>
        <TooltipTrigger
          data-slot="button"
          render={<Button aria-label="Download" onClick={onDownload} type="button" />}
        >
          <Download data-icon="inline-start" />
        </TooltipTrigger>
        <TooltipContent>Download</TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger
          data-slot="button"
          render={
            <Button
              aria-label="Rename or move"
              onClick={onRename}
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
          data-slot="button"
          render={
            <Button aria-label="Delete" onClick={onDelete} type="button" variant="destructive" />
          }
        >
          <Trash2 data-icon="inline-start" />
        </TooltipTrigger>
        <TooltipContent>Delete</TooltipContent>
      </Tooltip>
    </div>
  );
}
