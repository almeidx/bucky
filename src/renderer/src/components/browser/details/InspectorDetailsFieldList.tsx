import type { ReactElement } from "react";
import { DescriptionList, type DescriptionListItem } from "#components/DescriptionList";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "#components/ui/accordion";
import { copyInspectorField } from "../../../commands/clipboard.js";
import type { InspectorDetailsSection } from "./inspectorDetailsModel.js";

export function InspectorDetailsFieldList({ sections }: { sections: InspectorDetailsSection[] }): ReactElement {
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
								onCopy: field.copyable === false ? undefined : () => void copyInspectorField(field.label, field.value),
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
