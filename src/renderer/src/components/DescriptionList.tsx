/* oxlint-disable jsx-a11y/prefer-tag-over-role -- shadcn ItemGroup supplies the list container, so composed Item children use matching listitem roles. */
import type { ComponentProps, ReactElement, ReactNode } from "react";
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemHeader,
  ItemTitle,
} from "#components/ui/item";

export interface DescriptionListItem {
  label: string;
  value: ReactNode;
}

interface DescriptionListProps extends Omit<ComponentProps<typeof ItemGroup>, "children"> {
  items: readonly DescriptionListItem[];
}

export function DescriptionList({ items, ...props }: DescriptionListProps): ReactElement {
  return (
    <ItemGroup {...props}>
      {items.map((item) => (
        <Item key={item.label} role="listitem" size="xs">
          <ItemContent className="min-w-0">
            <ItemHeader>
              <ItemTitle className="shrink-0">{item.label}</ItemTitle>
              <ItemDescription className="line-clamp-none min-w-0 break-words">
                {item.value}
              </ItemDescription>
            </ItemHeader>
          </ItemContent>
        </Item>
      ))}
    </ItemGroup>
  );
}
