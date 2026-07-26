import { Download, PanelRight, TerminalSquare } from "lucide-react";
import type { ReactElement } from "react";
import { Button } from "../ui/button.js";
import { ToggleGroup, ToggleGroupItem } from "../ui/toggle-group.js";
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/tooltip.js";
import type { WorkspaceToolbarModel } from "./workspaceToolbarModel.js";
import type { WorkspaceToolbarProps } from "./workspaceTopBarTypes.js";
import { ThemeToggle } from "./ThemeToggle.js";

interface WorkspaceToolbarViewControlsProps {
  model: Pick<WorkspaceToolbarModel, "inspectorButton" | "transferButton">;
  onOpenDiagnostics: WorkspaceToolbarProps["onOpenDiagnostics"];
  onToggleInspector: WorkspaceToolbarProps["onToggleInspector"];
  onToggleTransfers: WorkspaceToolbarProps["onToggleTransfers"];
}

export function WorkspaceToolbarViewControls({
  model,
  onOpenDiagnostics,
  onToggleInspector,
  onToggleTransfers,
}: WorkspaceToolbarViewControlsProps): ReactElement {
  const value = [
    ...(model.inspectorButton.pressed ? ["inspector"] : []),
    ...(model.transferButton.pressed ? ["transfers"] : []),
  ];

  return (
    <div className="flex items-center gap-2">
      <ToggleGroup
        aria-label="Workspace views"
        multiple
        size="lg"
        value={value}
        variant="outline"
        onValueChange={(nextValue) => {
          if (nextValue.includes("inspector") !== model.inspectorButton.pressed) {
            onToggleInspector();
          }
          if (nextValue.includes("transfers") !== model.transferButton.pressed) {
            onToggleTransfers();
          }
        }}
      >
        <Tooltip>
          <TooltipTrigger
            render={
              <ToggleGroupItem
                aria-label={model.inspectorButton.ariaLabel}
                data-workspace-toolbar-control="inspector"
                disabled={model.inspectorButton.disabled}
                value="inspector"
              />
            }
          >
            <PanelRight data-icon="inline-start" />
          </TooltipTrigger>
          <TooltipContent>{model.inspectorButton.tooltip}</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger
            render={
              <ToggleGroupItem
                aria-label={model.transferButton.ariaLabel}
                data-workspace-toolbar-control="transfers"
                data-workspace-transfer-toggle=""
                disabled={model.transferButton.disabled}
                value="transfers"
              />
            }
          >
            <Download data-icon="inline-start" />
          </TooltipTrigger>
          <TooltipContent>{model.transferButton.tooltip}</TooltipContent>
        </Tooltip>
      </ToggleGroup>
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              aria-label="Open diagnostics"
              size="icon-lg"
              type="button"
              variant="outline"
              onClick={onOpenDiagnostics}
            />
          }
        >
          <TerminalSquare data-icon="inline-start" />
        </TooltipTrigger>
        <TooltipContent>Open diagnostics</TooltipContent>
      </Tooltip>
      <ThemeToggle />
    </div>
  );
}
