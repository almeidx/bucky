import { ArrowDown, ArrowUp, ChevronsUpDown, type LucideIcon } from "lucide-react";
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
import {
	OBJECT_TABLE_SORT_COLUMNS,
	OBJECT_TABLE_SORT_LABELS,
	type ObjectTableSortColumn,
	type ObjectTableSortState,
} from "../listing/object-table/objectTableTypes.js";
import { getNextObjectTableSort } from "../listing/object-table/objectTableViewModel.js";
import { requestSort } from "../listing/object-table/objectTableViewStateActions.js";

interface ObjectTableResponsiveSortMenuProps {
	controlOwnerId: string;
	open: boolean;
	sort?: ObjectTableSortState;
	onOpenChange: (open: boolean) => void;
}

export function ObjectTableResponsiveSortMenu({
	controlOwnerId,
	open,
	sort,
	onOpenChange,
}: ObjectTableResponsiveSortMenuProps): ReactElement {
	const model = buildObjectTableResponsiveSortModel(sort);
	const SortIcon = model.icon;

	return (
		<div className="object-table-responsive-sort flex justify-end p-1.5" data-object-table-responsive-sort="">
			<DropdownMenu open={open} onOpenChange={onOpenChange}>
				<DropdownMenuTrigger
					aria-label={model.triggerLabel}
					data-object-table-sort-control="compact"
					data-object-table-sort-owner={controlOwnerId}
					render={<Button className="w-52 max-w-full justify-between" size="sm" type="button" variant="outline" />}
				>
					<span className="truncate">{model.summary}</span>
					<SortIcon aria-hidden="true" data-icon="inline-end" />
				</DropdownMenuTrigger>
				<DropdownMenuContent align="end" className="w-64 max-w-[calc(100vw-1rem)]">
					<DropdownMenuGroup>
						<DropdownMenuLabel>{model.menuLabel}</DropdownMenuLabel>
						{model.actions.map((action) => {
							const ActionIcon = action.icon;
							return (
								<DropdownMenuItem
									aria-label={action.ariaLabel}
									data-object-table-sort-column={action.column}
									data-object-table-sort-control="compact-item"
									data-object-table-sort-owner={controlOwnerId}
									key={action.column}
									onClick={() => void requestSort(action.column)}
								>
									<ActionIcon aria-hidden="true" />
									<span>{action.label}</span>
									<span className="ml-auto text-muted-foreground">{action.directionLabel}</span>
								</DropdownMenuItem>
							);
						})}
					</DropdownMenuGroup>
				</DropdownMenuContent>
			</DropdownMenu>
		</div>
	);
}

interface ObjectTableResponsiveSortAction {
	ariaLabel: string;
	column: ObjectTableSortColumn;
	direction: ObjectTableSortState["direction"];
	directionLabel: string;
	icon: LucideIcon;
	label: string;
}

interface ObjectTableResponsiveSortModel {
	actions: ObjectTableResponsiveSortAction[];
	icon: LucideIcon;
	menuLabel: string;
	summary: string;
	triggerLabel: string;
}

export function buildObjectTableResponsiveSortModel(
	sort: ObjectTableSortState | undefined,
): ObjectTableResponsiveSortModel {
	const summary = sort ? OBJECT_TABLE_SORT_LABELS[sort.column] : "Sort";

	return {
		actions: OBJECT_TABLE_SORT_COLUMNS.map((column) => {
			const nextSort = getNextObjectTableSort(sort, column);
			const label = OBJECT_TABLE_SORT_LABELS[column];
			const nextDirectionLabel = directionLabel(nextSort.direction);
			return {
				ariaLabel: `Sort by ${label}, ${nextDirectionLabel.toLowerCase()}`,
				column,
				direction: nextSort.direction,
				directionLabel: nextDirectionLabel,
				icon: directionIcon(nextSort.direction),
				label,
			};
		}),
		icon: sort ? directionIcon(sort.direction) : ChevronsUpDown,
		menuLabel: "Sort by",
		summary,
		triggerLabel: sort
			? `Sort objects. Currently sorted by ${summary}, ${directionLabel(sort.direction).toLowerCase()}. Open sort menu.`
			: "Sort objects. Open sort menu.",
	};
}

function directionIcon(direction: ObjectTableSortState["direction"]): LucideIcon {
	return direction === "asc" ? ArrowUp : ArrowDown;
}

function directionLabel(direction: ObjectTableSortState["direction"]): string {
	return direction === "asc" ? "Ascending" : "Descending";
}
