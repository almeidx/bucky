import { ChevronDown } from "lucide-react";
import type { ReactElement } from "react";
import { Button } from "../ui/button.js";
import { CollapsibleTrigger } from "../ui/collapsible.js";

interface TransferDrawerHeaderProps {
  summary: string;
}

export function TransferDrawerHeader({ summary }: TransferDrawerHeaderProps): ReactElement {
  return (
    <div className="drawer-header">
      <span>Transfers</span>
      <small>{summary}</small>
      <CollapsibleTrigger
        render={
          <Button
            aria-label="Hide transfers"
            className="icon-button subtle"
            size="icon"
            title="Hide transfers"
            type="button"
            variant="ghost"
          />
        }
      >
        <ChevronDown className="flip" data-icon="inline-start" />
      </CollapsibleTrigger>
    </div>
  );
}
