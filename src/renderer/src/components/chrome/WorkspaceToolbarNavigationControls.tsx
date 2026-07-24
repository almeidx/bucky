import { ArrowUp, ChevronLeft, ChevronRight, RefreshCw, Upload } from "lucide-react";
import type { ReactElement } from "react";
import { Button } from "../ui/button.js";
import { ButtonGroup } from "../ui/button-group.js";
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/tooltip.js";
import type { WorkspaceToolbarModel } from "./workspaceToolbarModel.js";
import type { WorkspaceToolbarProps } from "./workspaceTopBarTypes.js";

interface WorkspaceToolbarNavigationControlsProps {
  model: Pick<WorkspaceToolbarModel, "backButton" | "forwardButton" | "upButton" | "uploadButton">;
  onNavigateHistory: WorkspaceToolbarProps["onNavigateHistory"];
  onNavigateUp: WorkspaceToolbarProps["onNavigateUp"];
  onRefresh: WorkspaceToolbarProps["onRefresh"];
  onUpload: WorkspaceToolbarProps["onUpload"];
  showSecondaryActions?: boolean;
}

export function WorkspaceToolbarNavigationControls({
  model,
  onNavigateHistory,
  onNavigateUp,
  onRefresh,
  onUpload,
  showSecondaryActions = true,
}: WorkspaceToolbarNavigationControlsProps): ReactElement {
  return (
    <>
      <ButtonGroup aria-label="Browser navigation">
        <Tooltip>
          <TooltipTrigger
            data-slot="button"
            render={
              <Button
                aria-label={model.backButton.ariaLabel}
                disabled={model.backButton.disabled}
                onClick={() => onNavigateHistory("back")}
                size="icon-lg"
                type="button"
                variant="outline"
              />
            }
          >
            <ChevronLeft data-icon="inline-start" />
          </TooltipTrigger>
          <TooltipContent>{model.backButton.tooltip}</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger
            data-slot="button"
            render={
              <Button
                aria-label={model.forwardButton.ariaLabel}
                disabled={model.forwardButton.disabled}
                onClick={() => onNavigateHistory("forward")}
                size="icon-lg"
                type="button"
                variant="outline"
              />
            }
          >
            <ChevronRight data-icon="inline-start" />
          </TooltipTrigger>
          <TooltipContent>{model.forwardButton.tooltip}</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger
            data-slot="button"
            render={
              <Button
                aria-label={model.upButton.ariaLabel}
                disabled={model.upButton.disabled}
                onClick={onNavigateUp}
                size="icon-lg"
                type="button"
                variant="outline"
              />
            }
          >
            <ArrowUp data-icon="inline-start" />
          </TooltipTrigger>
          <TooltipContent>{model.upButton.tooltip}</TooltipContent>
        </Tooltip>
      </ButtonGroup>
      {showSecondaryActions && (
        <>
          <Tooltip>
            <TooltipTrigger
              data-slot="button"
              render={
                <Button
                  aria-label="Refresh"
                  data-workspace-toolbar-control="refresh"
                  onClick={onRefresh}
                  size="icon-lg"
                  type="button"
                  variant="outline"
                />
              }
            >
              <RefreshCw data-icon="inline-start" />
            </TooltipTrigger>
            <TooltipContent>Refresh</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger
              data-slot="button"
              render={
                <Button
                  aria-label={model.uploadButton.ariaLabel}
                  data-workspace-toolbar-control="upload"
                  disabled={model.uploadButton.disabled}
                  onClick={onUpload}
                  size="icon-lg"
                  type="button"
                  variant="outline"
                />
              }
            >
              <Upload data-icon="inline-start" />
            </TooltipTrigger>
            <TooltipContent>{model.uploadButton.tooltip}</TooltipContent>
          </Tooltip>
        </>
      )}
    </>
  );
}
