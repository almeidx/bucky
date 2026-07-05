import { Fragment, type ReactElement } from "react";
import type { InspectorDetailsField } from "./inspectorDetailsModel.js";

interface InspectorDetailsFieldListProps {
  fields: InspectorDetailsField[];
}

export function InspectorDetailsFieldList({
  fields,
}: InspectorDetailsFieldListProps): ReactElement {
  return (
    <dl>
      {fields.map((field) => (
        <Fragment key={field.label}>
          <dt>{field.label}</dt>
          <dd>{field.value}</dd>
        </Fragment>
      ))}
    </dl>
  );
}
