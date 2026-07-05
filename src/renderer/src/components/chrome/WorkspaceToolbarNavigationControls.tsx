import { ArrowUp, ChevronLeft, ChevronRight, RefreshCw, Upload } from "lucide-react";
import type { ReactElement } from "react";
import { AppButton } from "../ui/AppButton.js";
import type { WorkspaceToolbarModel } from "./workspaceToolbarModel.js";
import type { WorkspaceToolbarProps } from "./workspaceTopBarTypes.js";

interface WorkspaceToolbarNavigationControlsProps {
  model: Pick<WorkspaceToolbarModel, "backButton" | "forwardButton" | "upButton" | "uploadButton">;
  onNavigateHistory: WorkspaceToolbarProps["onNavigateHistory"];
  onNavigateUp: WorkspaceToolbarProps["onNavigateUp"];
  onRefresh: WorkspaceToolbarProps["onRefresh"];
  onUpload: WorkspaceToolbarProps["onUpload"];
}

export function WorkspaceToolbarNavigationControls({
  model,
  onNavigateHistory,
  onNavigateUp,
  onRefresh,
  onUpload,
}: WorkspaceToolbarNavigationControlsProps): ReactElement {
  return (
    <>
      <AppButton
        aria-label={model.backButton.ariaLabel}
        className={model.backButton.className}
        disabled={model.backButton.disabled}
        onClick={() => onNavigateHistory("back")}
        title={model.backButton.title}
      >
        <ChevronLeft />
      </AppButton>
      <AppButton
        aria-label={model.forwardButton.ariaLabel}
        className={model.forwardButton.className}
        disabled={model.forwardButton.disabled}
        onClick={() => onNavigateHistory("forward")}
        title={model.forwardButton.title}
      >
        <ChevronRight />
      </AppButton>
      <AppButton
        aria-label={model.upButton.ariaLabel}
        className={model.upButton.className}
        disabled={model.upButton.disabled}
        onClick={onNavigateUp}
        title={model.upButton.title}
      >
        <ArrowUp />
      </AppButton>
      <AppButton aria-label="Refresh" className="icon-button" onClick={onRefresh} title="Refresh">
        <RefreshCw />
      </AppButton>
      <AppButton
        aria-label={model.uploadButton.ariaLabel}
        className={model.uploadButton.className}
        disabled={model.uploadButton.disabled}
        onClick={onUpload}
        title={model.uploadButton.title}
      >
        <Upload />
      </AppButton>
    </>
  );
}
