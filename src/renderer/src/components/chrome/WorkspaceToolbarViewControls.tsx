import { Download, PanelRight } from "lucide-react";
import type { ReactElement } from "react";
import { AppButton } from "../ui/AppButton.js";
import type { WorkspaceToolbarModel } from "./workspaceToolbarModel.js";
import type { WorkspaceToolbarProps } from "./workspaceTopBarTypes.js";
import { ThemeToggle } from "./ThemeToggle.js";

interface WorkspaceToolbarViewControlsProps {
  model: Pick<WorkspaceToolbarModel, "inspectorButton" | "transferButton">;
  onToggleInspector: WorkspaceToolbarProps["onToggleInspector"];
  onToggleTransfers: WorkspaceToolbarProps["onToggleTransfers"];
}

export function WorkspaceToolbarViewControls({
  model,
  onToggleInspector,
  onToggleTransfers,
}: WorkspaceToolbarViewControlsProps): ReactElement {
  return (
    <>
      <AppButton
        aria-label={model.inspectorButton.ariaLabel}
        aria-pressed={model.inspectorButton.pressed}
        className={model.inspectorButton.className}
        onClick={onToggleInspector}
        title={model.inspectorButton.title}
      >
        <PanelRight />
      </AppButton>
      <AppButton
        aria-label={model.transferButton.ariaLabel}
        aria-pressed={model.transferButton.pressed}
        className={model.transferButton.className}
        onClick={onToggleTransfers}
        title={model.transferButton.title}
      >
        <Download />
      </AppButton>
      <ThemeToggle />
    </>
  );
}
