import type { ReactElement } from "react";
import { DescriptionList } from "#components/DescriptionList";
import type { InspectorDetailsField } from "./inspectorDetailsModel.js";

interface InspectorDetailsFieldListProps {
  fields: InspectorDetailsField[];
}

export function InspectorDetailsFieldList({
  fields,
}: InspectorDetailsFieldListProps): ReactElement {
  return <DescriptionList items={fields} />;
}
