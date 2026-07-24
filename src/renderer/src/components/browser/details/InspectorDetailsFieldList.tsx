import type { ReactElement } from "react";
import { DescriptionList } from "#components/DescriptionList";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "#components/ui/accordion";
import type { InspectorDetailsSection } from "./inspectorDetailsModel.js";

interface InspectorDetailsFieldListProps {
  sections: InspectorDetailsSection[];
}

export function InspectorDetailsFieldList({
  sections,
}: InspectorDetailsFieldListProps): ReactElement {
  return (
    <Accordion className="mx-2 mb-2 w-[calc(100%-1rem)]" defaultValue={["overview"]}>
      {sections.map((section) => (
        <AccordionItem key={section.id} value={section.id}>
          <AccordionTrigger>{section.title}</AccordionTrigger>
          <AccordionContent>
            <DescriptionList
              emphasis="value"
              items={section.fields}
              presentation={section.id === "overview" || section.id === "http" ? "table" : "items"}
            />
          </AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  );
}
