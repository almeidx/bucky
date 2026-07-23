import { Plus, X } from "lucide-react";
import type { ReactElement } from "react";
import { Button } from "../ui/button.js";
import { ButtonGroup } from "../ui/button-group.js";
import { ScrollArea } from "../ui/scroll-area.js";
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
    <div className="flex min-w-0 flex-1 items-center gap-1">
      <ScrollArea className="min-w-0 flex-1 whitespace-nowrap" orientation="horizontal">
        <TabsList className="min-w-max justify-start" variant="line">
          {tabs.map((item) => {
            const label = workspaceTabLabel(item);
            const location = workspaceTabLocation(item);

            return (
              <ButtonGroup
                aria-label={`${location} tab controls`}
                className="min-w-[118px] max-w-[220px] flex-none"
                key={item.id}
                onAuxClick={(event) => onCloseTabAuxClick(item, event)}
              >
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <TabsTrigger
                        aria-label={`Activate tab ${location}`}
                        className="min-w-0 flex-1 overflow-hidden"
                        value={item.id}
                      />
                    }
                  >
                    <span className="truncate">{label}</span>
                  </TooltipTrigger>
                  <TooltipContent>{location}</TooltipContent>
                </Tooltip>
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <Button
                        aria-label={`Close tab ${location}`}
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
      </ScrollArea>
      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              aria-label="New tab"
              className="flex-none"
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

function workspaceTabLabel(item: WorkspaceTabStripProps["tabs"][number]): string {
  if (!item.bucket) {
    return "New tab";
  }
  const prefixSegment = item.prefix?.split("/").filter(Boolean).at(-1);
  return prefixSegment ? `${item.bucket} / ${prefixSegment}` : item.bucket;
}

function workspaceTabLocation(item: WorkspaceTabStripProps["tabs"][number]): string {
  return item.bucket ? `s3://${item.bucket}/${item.prefix ?? ""}` : "New tab";
}
