import { ChevronUp } from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import { Button } from "../ui/button.js";
import { CardAction, CardDescription, CardHeader, CardTitle } from "../ui/card.js";
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/tooltip.js";

interface TransferDrawerHeaderProps {
  summary: string;
  tabList?: ReactNode;
  onHideActivation(trigger: HTMLButtonElement, keyboard: boolean): void;
  onToggle(): void;
}

export function TransferDrawerHeader({
  summary,
  tabList,
  onHideActivation,
  onToggle,
}: TransferDrawerHeaderProps): ReactElement {
  return (
    <CardHeader className="min-w-0">
      <CardTitle>Transfers</CardTitle>
      <CardDescription className="min-w-0 truncate">{summary}</CardDescription>
      <CardAction className="flex items-center gap-2">
        {tabList}
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                aria-label="Hide transfers"
                size="icon"
                type="button"
                variant="ghost"
                onClick={(event) => {
                  onHideActivation(event.currentTarget, event.detail === 0);
                  onToggle();
                }}
              />
            }
          >
            <ChevronUp data-icon="inline-start" />
          </TooltipTrigger>
          <TooltipContent>Hide transfers</TooltipContent>
        </Tooltip>
      </CardAction>
    </CardHeader>
  );
}
