/* oxlint-disable jsx-a11y/prefer-tag-over-role -- The stock ItemGroup is an ARIA list container, so its Item children need matching listitem roles. */
import type { ReactElement } from "react";
import { Item, ItemContent, ItemGroup, ItemTitle } from "#components/ui/item";

interface PreviewItemListProps {
  "aria-label": string;
  items: readonly string[];
}

export function PreviewItemList({
  "aria-label": ariaLabel,
  items,
}: PreviewItemListProps): ReactElement {
  return (
    <ItemGroup aria-label={ariaLabel}>
      {items.map((item, index) => (
        <Item key={`${index}:${item}`} role="listitem" size="xs">
          <ItemContent>
            <ItemTitle className="line-clamp-none break-all">{item}</ItemTitle>
          </ItemContent>
        </Item>
      ))}
    </ItemGroup>
  );
}
