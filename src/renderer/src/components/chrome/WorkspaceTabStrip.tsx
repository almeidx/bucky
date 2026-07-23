import { Plus, X } from "lucide-react";
import type { ReactElement } from "react";
import { Button } from "../ui/button.js";
import { ButtonGroup } from "../ui/button-group.js";
import { TabsList, TabsTrigger } from "../ui/tabs.js";
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/tooltip.js";
import type { WorkspaceTabStripProps } from "./workspaceTopBarTypes.js";

export function WorkspaceTabStrip({
  tabs,
  onCloseTab,
  onCloseTabAuxClick,
  onNewTab,
}: WorkspaceTabStripProps): ReactElement {
  return (
    <div className="flex min-w-0 items-center gap-2">
      <TabsList className="min-w-0 flex-1 justify-start overflow-x-auto">
        {tabs.map((item) => {
          const label = item.bucket ?? "New tab";

          return (
            <ButtonGroup
              aria-label={`${label} tab controls`}
              className="min-w-[118px] max-w-[220px] flex-none"
              key={item.id}
              onAuxClick={(event) => onCloseTabAuxClick(item, event)}
            >
              <Tooltip>
                <TooltipTrigger
                  render={
                    <TabsTrigger
                      aria-label={`Activate tab ${label}`}
                      className="min-w-0 flex-1 overflow-hidden"
                      value={item.id}
                    />
                  }
                >
                  <span className="truncate">{label}</span>
                </TooltipTrigger>
                <TooltipContent>{item.prefix ? `${label} · ${item.prefix}` : label}</TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      aria-label={`Close tab ${label}`}
                      onClick={() => onCloseTab(item)}
                      size="icon-sm"
                      type="button"
                      variant="ghost"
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
      </TabsList>
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              aria-label="New tab"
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
