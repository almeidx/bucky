import { ReactElement } from "react";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "../ui/field.js";
import { Textarea } from "../ui/textarea.js";
import type { ConnectionFormApi } from "./useConnectionForm.js";

interface ConnectionBucketsSectionProps {
  form: ConnectionFormApi;
}

export function ConnectionBucketsSection({ form }: ConnectionBucketsSectionProps): ReactElement {
  return (
    <FieldSet>
      <FieldLegend>Buckets</FieldLegend>
      <FieldGroup>
        <form.Field name="pinnedBuckets">
          {(field) => (
            <Field>
              <FieldLabel htmlFor="connection-pinned-buckets">Pinned buckets</FieldLabel>
              <Textarea
                aria-describedby="connection-pinned-buckets-description"
                autoCapitalize="none"
                autoCorrect="off"
                id="connection-pinned-buckets"
                name={field.name}
                placeholder="one-bucket-per-line"
                spellCheck={false}
                value={field.state.value}
                onChange={(event) => field.handleChange(event.currentTarget.value)}
              />
              <FieldDescription id="connection-pinned-buckets-description">
                One name per line for buckets that discovery cannot list.
              </FieldDescription>
            </Field>
          )}
        </form.Field>
      </FieldGroup>
    </FieldSet>
  );
}
