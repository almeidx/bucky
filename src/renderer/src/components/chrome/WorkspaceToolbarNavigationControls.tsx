import {
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  FilePlus2,
  FolderPlus,
  RefreshCw,
  Upload,
  X,
} from "lucide-react";
import type { ReactElement } from "react";
import { Button } from "../ui/button.js";
import { ButtonGroup } from "../ui/button-group.js";
import { Spinner } from "../ui/spinner.js";
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/tooltip.js";
import type { WorkspaceToolbarModel } from "./workspaceToolbarModel.js";
import type { WorkspaceToolbarProps } from "./workspaceTopBarTypes.js";

interface WorkspaceToolbarNavigationControlsProps {
  model: Pick<
    WorkspaceToolbarModel,
    "backButton" | "createButton" | "forwardButton" | "refreshButton" | "upButton" | "uploadButton"
  >;
  onNavigateHistory: WorkspaceToolbarProps["onNavigateHistory"];
  onNavigateUp: WorkspaceToolbarProps["onNavigateUp"];
  onNewFolder: WorkspaceToolbarProps["onNewFolder"];
  onNewTextFile: WorkspaceToolbarProps["onNewTextFile"];
  onRefresh: WorkspaceToolbarProps["onRefresh"];
  onUpload: WorkspaceToolbarProps["onUpload"];
  showSecondaryActions?: boolean;
}

// `focusableWhenDisabled` uses aria-disabled instead of the native :disabled state so Base UI
// can keep tooltip triggers hoverable and focusable. Preserve the stock disabled opacity here.
const FOCUSABLE_DISABLED_BUTTON_CLASS_NAME = "aria-disabled:opacity-50";

export function WorkspaceToolbarNavigationControls({
  model,
  onNavigateHistory,
  onNavigateUp,
  onNewFolder,
  onNewTextFile,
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
                className={FOCUSABLE_DISABLED_BUTTON_CLASS_NAME}
                disabled={model.backButton.disabled}
                focusableWhenDisabled
                onClick={() => onNavigateHistory("back")}
                size="icon-lg"
                type="button"
                variant="outline"
              />
            }
          >
            <ChevronLeft data-icon="inline-start" />
          </TooltipTrigger>
          <TooltipContent className="break-words">{model.backButton.tooltip}</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger
            data-slot="button"
            render={
              <Button
                aria-label={model.forwardButton.ariaLabel}
                className={FOCUSABLE_DISABLED_BUTTON_CLASS_NAME}
                disabled={model.forwardButton.disabled}
                focusableWhenDisabled
                onClick={() => onNavigateHistory("forward")}
                size="icon-lg"
                type="button"
                variant="outline"
              />
            }
          >
            <ChevronRight data-icon="inline-start" />
          </TooltipTrigger>
          <TooltipContent className="break-words">{model.forwardButton.tooltip}</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger
            data-slot="button"
            render={
              <Button
                aria-label={model.upButton.ariaLabel}
                className={FOCUSABLE_DISABLED_BUTTON_CLASS_NAME}
                disabled={model.upButton.disabled}
                focusableWhenDisabled
                onClick={onNavigateUp}
                size="icon-lg"
                type="button"
                variant="outline"
              />
            }
          >
            <ArrowUp data-icon="inline-start" />
          </TooltipTrigger>
          <TooltipContent className="break-words">{model.upButton.tooltip}</TooltipContent>
        </Tooltip>
      </ButtonGroup>
      <Tooltip>
        <TooltipTrigger
          data-slot="button"
          render={
            <Button
              aria-busy={model.refreshButton.busy}
              aria-label={model.refreshButton.ariaLabel}
              className={FOCUSABLE_DISABLED_BUTTON_CLASS_NAME}
              data-workspace-toolbar-control="refresh"
              disabled={model.refreshButton.disabled}
              focusableWhenDisabled
              onClick={onRefresh}
              size="icon-lg"
              type="button"
              variant="outline"
            />
          }
        >
          {model.refreshButton.cancelable ? (
            <>
              <Spinner
                aria-hidden="true"
                className="group-focus-visible/button:hidden group-hover/button:hidden"
                data-icon="inline-start"
              />
              <X
                aria-hidden="true"
                className="hidden group-focus-visible/button:block group-hover/button:block"
                data-icon="inline-start"
              />
            </>
          ) : model.refreshButton.busy ? (
            <Spinner aria-hidden="true" data-icon="inline-start" />
          ) : (
            <RefreshCw data-icon="inline-start" />
          )}
        </TooltipTrigger>
        <TooltipContent>{model.refreshButton.tooltip}</TooltipContent>
      </Tooltip>
      {showSecondaryActions && (
        <>
          <Tooltip>
            <TooltipTrigger
              data-slot="button"
              render={
                <Button
                  aria-label="New Folder"
                  className={FOCUSABLE_DISABLED_BUTTON_CLASS_NAME}
                  data-workspace-toolbar-control="new-folder"
                  disabled={model.createButton.disabled}
                  focusableWhenDisabled
                  onClick={onNewFolder}
                  size="icon-lg"
                  type="button"
                  variant="outline"
                />
              }
            >
              <FolderPlus data-icon="inline-start" />
            </TooltipTrigger>
            <TooltipContent>New Folder</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger
              data-slot="button"
              render={
                <Button
                  aria-label="New Text File"
                  className={FOCUSABLE_DISABLED_BUTTON_CLASS_NAME}
                  data-workspace-toolbar-control="new-text-file"
                  disabled={model.createButton.disabled}
                  focusableWhenDisabled
                  onClick={onNewTextFile}
                  size="icon-lg"
                  type="button"
                  variant="outline"
                />
              }
            >
              <FilePlus2 data-icon="inline-start" />
            </TooltipTrigger>
            <TooltipContent>New Text File</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger
              data-slot="button"
              render={
                <Button
                  aria-label={model.uploadButton.ariaLabel}
                  className={FOCUSABLE_DISABLED_BUTTON_CLASS_NAME}
                  data-workspace-toolbar-control="upload"
                  disabled={model.uploadButton.disabled}
                  focusableWhenDisabled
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
