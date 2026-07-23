import { ChevronUp } from "lucide-react";
import type { ReactElement } from "react";
import { Button } from "../ui/button.js";
import { CollapsibleTrigger } from "../ui/collapsible.js";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemHeader,
  ItemTitle,
} from "../ui/item.js";

interface TransferDrawerHeaderProps {
  summary: string;
}

export function TransferDrawerHeader({ summary }: TransferDrawerHeaderProps): ReactElement {
  return (
    <Item className="min-w-0 flex-nowrap" size="xs">
      <ItemContent className="min-w-0">
        <ItemHeader>
          <ItemTitle>Transfers</ItemTitle>
          <ItemDescription className="min-w-0 truncate">{summary}</ItemDescription>
        </ItemHeader>
      </ItemContent>
      <ItemActions>
        <CollapsibleTrigger
          render={
            <Button aria-label="Hide transfers" size="icon-lg" type="button" variant="ghost" />
          }
        >
          <ChevronUp data-icon="inline-start" />
        </CollapsibleTrigger>
      </ItemActions>
    </Item>
  );
}
