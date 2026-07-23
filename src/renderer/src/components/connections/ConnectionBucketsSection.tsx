import { ReactElement } from "react";
import { Folder } from "lucide-react";
import { Field, FieldGroup, FieldLabel, FieldLegend, FieldSet } from "../ui/field.js";
import { Textarea } from "../ui/textarea.js";
import type { ConnectionFormApi } from "./useConnectionForm.js";

interface ConnectionBucketsSectionProps {
  form: ConnectionFormApi;
}

export function ConnectionBucketsSection({ form }: ConnectionBucketsSectionProps): ReactElement {
  return (
    <FieldSet>
      <FieldLegend>
        <Folder data-icon="inline-start" />
        Buckets
      </FieldLegend>
      <FieldGroup>
        <form.Field name="pinnedBuckets">
          {(field) => (
            <Field>
              <FieldLabel htmlFor="connection-pinned-buckets">Pinned buckets</FieldLabel>
              <Textarea
                aria-label="Pinned buckets"
                id="connection-pinned-buckets"
                name={field.name}
                placeholder="one-bucket-per-line"
                value={field.state.value}
                onChange={(event) => field.handleChange(event.currentTarget.value)}
              />
            </Field>
          )}
        </form.Field>
      </FieldGroup>
    </FieldSet>
  );
}
