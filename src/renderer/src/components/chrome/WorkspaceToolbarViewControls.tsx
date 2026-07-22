import { Download, PanelRight } from "lucide-react";
import type { ReactElement } from "react";
import { Toggle } from "../ui/toggle.js";
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/tooltip.js";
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
    <div className="flex items-center gap-2">
      <Tooltip>
        <TooltipTrigger
          data-slot="toggle"
          render={
            <Toggle
              aria-label={model.inspectorButton.ariaLabel}
              pressed={model.inspectorButton.pressed}
              size="lg"
              variant="outline"
              onPressedChange={onToggleInspector}
            />
          }
        >
          <PanelRight data-icon="inline-start" />
        </TooltipTrigger>
        <TooltipContent>{model.inspectorButton.tooltip}</TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger
          data-slot="toggle"
          render={
            <Toggle
              aria-label={model.transferButton.ariaLabel}
              pressed={model.transferButton.pressed}
              size="lg"
              variant="outline"
              onPressedChange={onToggleTransfers}
            />
          }
        >
          <Download data-icon="inline-start" />
        </TooltipTrigger>
        <TooltipContent>{model.transferButton.tooltip}</TooltipContent>
      </Tooltip>
      <ThemeToggle />
    </div>
  );
}
