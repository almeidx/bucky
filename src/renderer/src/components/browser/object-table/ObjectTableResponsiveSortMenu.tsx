import type { ReactElement } from "react";
import { Button } from "#components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "#components/ui/dropdown-menu";
import { buildObjectTableResponsiveSortModel } from "./objectTableResponsiveSortModel.js";
import type { ObjectTableSortColumn, ObjectTableSortState } from "./objectTableTypes.js";

interface ObjectTableResponsiveSortMenuProps {
  controlOwnerId: string;
  open: boolean;
  sort?: ObjectTableSortState;
  onOpenChange(open: boolean): void;
  onSort(column: ObjectTableSortColumn): Promise<void>;
}

export function ObjectTableResponsiveSortMenu({
  controlOwnerId,
  open,
  sort,
  onOpenChange,
  onSort,
}: ObjectTableResponsiveSortMenuProps): ReactElement {
  const model = buildObjectTableResponsiveSortModel(sort);
  const SortIcon = model.icon;

  return (
    <div className="object-table-responsive-sort p-1.5" data-object-table-responsive-sort="">
      <DropdownMenu open={open} onOpenChange={onOpenChange}>
        <DropdownMenuTrigger
          aria-label={model.triggerLabel}
          data-object-table-sort-control="compact"
          data-object-table-sort-owner={controlOwnerId}
          render={
            <Button className="w-full justify-between" size="sm" type="button" variant="outline" />
          }
        >
          <span className="truncate">{model.summary}</span>
          <SortIcon aria-hidden="true" data-icon="inline-end" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuGroup>
            <DropdownMenuLabel>{model.summary}</DropdownMenuLabel>
            {model.actions.map((action) => {
              const ActionIcon = action.icon;
              return (
                <DropdownMenuItem
                  data-object-table-sort-column={action.column}
                  data-object-table-sort-control="compact-item"
                  data-object-table-sort-owner={controlOwnerId}
                  key={action.column}
                  onClick={() => void onSort(action.column)}
                >
                  <ActionIcon aria-hidden="true" />
                  {action.label}
                </DropdownMenuItem>
              );
            })}
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
