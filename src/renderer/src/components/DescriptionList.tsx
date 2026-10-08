/* oxlint-disable jsx-a11y/prefer-tag-over-role -- shadcn ItemGroup supplies the list container, so composed Item children use matching listitem roles. */
import { Copy } from "lucide-react";
import type { ComponentProps, ReactElement, ReactNode } from "react";
import { Button } from "#components/ui/button";
import { Item, ItemContent, ItemDescription, ItemGroup, ItemHeader, ItemTitle } from "#components/ui/item";
import { Table, TableBody, TableCell, TableHead, TableRow } from "#components/ui/table";

export interface DescriptionListItem {
	label: string;
	onCopy?: () => void;
	value: ReactNode;
}

interface DescriptionListProps extends Omit<ComponentProps<"div">, "children"> {
	emphasis?: "label" | "value";
	items: readonly DescriptionListItem[];
	presentation?: "items" | "table";
}

export function DescriptionList({
	emphasis = "label",
	items,
	presentation = "items",
	...props
}: DescriptionListProps): ReactElement {
	if (presentation === "table") {
		return (
			<div {...props}>
				<Table>
					<TableBody>
						{items.map((item) => (
							<TableRow key={item.label}>
								<TableHead className="w-2/5 align-top whitespace-normal" scope="row">
									{item.label}
								</TableHead>
								<TableCell className="min-w-0 align-top whitespace-normal break-words">
									<span className="flex items-start gap-1">
										<span className="min-w-0 break-words">{item.value}</span>
										{item.onCopy && <DescriptionListCopyButton item={item} />}
									</span>
								</TableCell>
							</TableRow>
						))}
					</TableBody>
				</Table>
			</div>
		);
	}

	return (
		<ItemGroup {...props}>
			{items.map((item) => (
				<Item key={item.label} role="listitem" size="xs">
					<ItemContent className="min-w-0">
						{emphasis === "value" ? (
							<>
								<ItemDescription className="line-clamp-1">{item.label}</ItemDescription>
								<span className="flex min-w-0 items-start gap-1">
									<ItemTitle className="line-clamp-none min-w-0 break-words">{item.value}</ItemTitle>
									{item.onCopy && <DescriptionListCopyButton item={item} />}
								</span>
							</>
						) : (
							<ItemHeader>
								<ItemTitle className="shrink-0">{item.label}</ItemTitle>
								<span className="flex min-w-0 items-start gap-1">
									<ItemDescription className="line-clamp-none min-w-0 break-words">{item.value}</ItemDescription>
									{item.onCopy && <DescriptionListCopyButton item={item} />}
								</span>
							</ItemHeader>
						)}
					</ItemContent>
				</Item>
			))}
		</ItemGroup>
	);
}

function DescriptionListCopyButton({ item }: { item: DescriptionListItem }): ReactElement {
	return (
		<Button
			aria-label={`Copy ${item.label}`}
			className="text-muted-foreground shrink-0"
			onClick={item.onCopy}
			size="icon-xs"
			type="button"
			variant="ghost"
		>
			<Copy />
		</Button>
	);
}
