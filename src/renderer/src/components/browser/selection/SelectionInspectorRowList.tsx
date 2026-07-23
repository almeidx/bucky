/* oxlint-disable jsx-a11y/prefer-tag-over-role -- The registry ItemGroup is an ARIA list container, so its Item children need matching listitem roles. */
import { File, FolderOpen } from "lucide-react";
import type { ReactElement } from "react";
import { Badge } from "#components/ui/badge";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "#components/ui/item";
import { formatRowTypeForDisplay } from "../../../formatters.js";
import type { SelectionInspectorModel } from "./selectionInspectorModel.js";

interface SelectionInspectorRowListProps {
  model: SelectionInspectorModel;
  selectedCount: number;
}

export function SelectionInspectorRowList({
  model,
  selectedCount,
}: SelectionInspectorRowListProps): ReactElement | null {
  if (selectedCount <= 1) {
    return null;
  }

  return (
    <ItemGroup aria-label="Selected rows">
      {model.visibleRows.map((row) => (
        <Item key={row.id} role="listitem" size="xs" variant="outline">
          <ItemMedia variant="icon">{row.type === "prefix" ? <FolderOpen /> : <File />}</ItemMedia>
          <ItemContent className="min-w-0">
            <ItemTitle>
              <code className="block truncate">{row.key}</code>
            </ItemTitle>
          </ItemContent>
          <ItemActions>
            <Badge variant="outline">{formatRowTypeForDisplay(row)}</Badge>
          </ItemActions>
        </Item>
      ))}
      {model.hiddenRowCount > 0 && (
        <Item role="listitem" size="xs" variant="muted">
          <ItemContent>
            <ItemDescription>{model.hiddenRowCount} more selected</ItemDescription>
          </ItemContent>
        </Item>
      )}
    </ItemGroup>
  );
}
