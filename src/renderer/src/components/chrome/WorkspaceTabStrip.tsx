import { Plus, X } from "lucide-react";
import type { ReactElement } from "react";
import { cn } from "../../lib/utils.js";
import { Button } from "../ui/button.js";
import { ButtonGroup } from "../ui/button-group.js";
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/tooltip.js";
import type { WorkspaceTabStripProps } from "./workspaceTopBarTypes.js";

export function WorkspaceTabStrip({
  activeTab,
  tabs,
  onActivateTab,
  onCloseTab,
  onCloseTabAuxClick,
  onNewTab,
}: WorkspaceTabStripProps): ReactElement {
  return (
    <div className="tabs flex min-h-8 items-center gap-2 overflow-x-auto overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {tabs.map((item) => {
        const label = item.bucket ?? "New tab";
        const active = item.id === activeTab?.id;

        return (
          <ButtonGroup
            aria-label={`${label} tab controls`}
            className={cn(
              "tab h-[30px] min-w-[118px] max-w-[220px] flex-none pr-0.5",
              active && "active",
            )}
            data-active={active ? "true" : undefined}
            key={item.id}
            onAuxClick={(event) => onCloseTabAuxClick(item, event)}
          >
            <Button
              aria-current={active ? "page" : undefined}
              aria-label={`Activate tab ${label}`}
              className="tab-activate h-full min-w-0 flex-1 justify-start overflow-hidden px-2"
              onClick={() => onActivateTab(item)}
              size="sm"
              title={item.prefix ? `${label} · ${item.prefix}` : label}
              type="button"
              variant={active ? "secondary" : "outline"}
            >
              <span className="tab-title min-w-0 flex-1 truncate text-left">{label}</span>
            </Button>
            <Tooltip>
              <TooltipTrigger
                data-slot="button"
                render={
                  <Button
                    aria-label={`Close tab ${label}`}
                    className="tab-close h-full"
                    onClick={() => onCloseTab(item)}
                    size="icon"
                    type="button"
                    variant={active ? "secondary" : "outline"}
                  />
                }
              >
                <X data-icon="inline-start" />
              </TooltipTrigger>
              <TooltipContent>Close tab</TooltipContent>
            </Tooltip>
          </ButtonGroup>
        );
      })}
      <Tooltip>
        <TooltipTrigger
          data-slot="button"
          render={
            <Button
              aria-label="New tab"
              className="new-tab"
              onClick={onNewTab}
              size="icon"
              type="button"
              variant="outline"
            />
          }
        >
          <Plus data-icon="inline-start" />
        </TooltipTrigger>
        <TooltipContent>New tab</TooltipContent>
      </Tooltip>
    </div>
  );
}
