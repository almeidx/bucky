import type { ReactElement } from "react";
import { DescriptionList, type DescriptionListItem } from "#components/DescriptionList";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "#components/ui/accordion";
import type { InspectorDetailsField, InspectorDetailsSection } from "./inspectorDetailsModel.js";

interface InspectorDetailsFieldListProps {
	onCopyField: (field: InspectorDetailsField) => void;
	sections: InspectorDetailsSection[];
}

export function InspectorDetailsFieldList({ onCopyField, sections }: InspectorDetailsFieldListProps): ReactElement {
	return (
		<Accordion className="mx-2 mb-2 w-[calc(100%-1rem)]" defaultValue={["overview"]}>
			{sections.map((section) => (
				<AccordionItem key={section.id} value={section.id}>
					<AccordionTrigger>{section.title}</AccordionTrigger>
					<AccordionContent>
						<DescriptionList
							emphasis="value"
							items={section.fields.map((field): DescriptionListItem => ({
								label: field.label,
								onCopy: field.copyable === false ? undefined : () => onCopyField(field),
								value: field.value,
							}))}
							presentation={section.id === "overview" || section.id === "http" ? "table" : "items"}
						/>
					</AccordionContent>
				</AccordionItem>
			))}
		</Accordion>
	);
}
