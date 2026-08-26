import { ChevronUp } from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import { Button } from "../ui/button.js";
import { CardAction, CardDescription, CardHeader, CardTitle } from "../ui/card.js";
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/tooltip.js";
import { TRANSFER_DRAWER_REGION_ID } from "./transferDrawerSemantics.js";

interface TransferDrawerHeaderProps {
  summary?: string;
  tabList?: ReactNode;
  onToggle(): void;
}

export function TransferDrawerHeader({
  summary,
  tabList,
  onToggle,
}: TransferDrawerHeaderProps): ReactElement {
  return (
    <CardHeader className="min-w-0">
      <CardTitle>Activity</CardTitle>
      {summary && <CardDescription className="min-w-0 truncate">{summary}</CardDescription>}
      <CardAction className="flex items-center gap-2">
        {tabList}
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                aria-controls={TRANSFER_DRAWER_REGION_ID}
                aria-label="Hide activity panel"
                size="icon"
                type="button"
                variant="ghost"
                onClick={onToggle}
              />
            }
          >
            <ChevronUp data-icon="inline-start" />
          </TooltipTrigger>
          <TooltipContent>Hide activity panel</TooltipContent>
        </Tooltip>
      </CardAction>
    </CardHeader>
  );
}
