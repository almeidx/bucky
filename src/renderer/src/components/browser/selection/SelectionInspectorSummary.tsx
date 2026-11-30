import type { ReactElement } from "react";
import { DescriptionList, type DescriptionListItem } from "#components/DescriptionList";
import { Item, ItemContent, ItemTitle } from "#components/ui/item";
import { formatBytes } from "../../../../../shared/modelFormatting.js";
import { pluralize } from "../../../formatters/countFormatters.js";
import { formatS3UriForDisplay, formatTimestamp } from "../../../formatters/objectDetailFormatters.js";
import { formatRowTypeForDisplay } from "../../../formatters/objectRowFormatters.js";
import type { SelectionInspectorModel } from "./selectionInspectorModel.js";

interface SelectionInspectorSummaryProps {
	bucket?: string;
	model: SelectionInspectorModel;
	selectedCount: number;
}

export function SelectionInspectorSummary({
	bucket,
	model,
	selectedCount,
}: SelectionInspectorSummaryProps): ReactElement {
	const items: DescriptionListItem[] = [
		{ label: "Bucket", value: bucket ?? "" },
		{ label: "Selected", value: pluralize(selectedCount, "item") },
		{ label: "Objects", value: pluralize(model.objectCount, "object") },
		{ label: "Prefixes", value: pluralize(model.prefixCount, "prefix", "prefixes") },
	];
	if (model.showFolderMarkers) {
		items.push({
			label: "Folder markers",
			value: pluralize(model.folderMarkerCount, "marker"),
		});
	}
	items.push(selectedSizeItem(model));
	if (model.singleRow) {
		items.push(
			{ label: "Type", value: formatRowTypeForDisplay(model.singleRow) },
			{ label: "Key", value: model.singleRow.key },
			{ label: "S3 URI", value: formatS3UriForDisplay(bucket, model.singleRow.key) },
			{ label: "Storage class", value: model.singleRow.storageClass ?? "" },
			{ label: "Last modified", value: formatTimestamp(model.singleRow.lastModified) },
		);
	}

	return (
		<>
			<Item size="sm">
				<ItemContent>
					<ItemTitle>
						<h2>{model.title}</h2>
					</ItemTitle>
				</ItemContent>
			</Item>
			<DescriptionList items={items} />
		</>
	);
}

function selectedSizeItem(model: SelectionInspectorModel): DescriptionListItem {
	if (model.unresolvedSizeCount === 0) {
		return { label: "Selected size", value: formatBytes(model.knownBytes) };
	}
	if (model.knownSizeCount === 0) {
		return {
			label: "Selected size",
			value: `Unresolved for ${pluralize(model.unresolvedSizeCount, "item")}`,
		};
	}
	return {
		label: "Selected size",
		value: `${formatBytes(model.knownBytes)} known · ${model.unresolvedSizeCount} unresolved`,
	};
}
