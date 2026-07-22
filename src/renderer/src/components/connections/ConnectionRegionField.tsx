import type { ReactElement } from "react";
import { Field, FieldLabel } from "../ui/field.js";
import { Input } from "../ui/input.js";
import { ConnectionFieldError, connectionFieldHasError } from "./ConnectionFieldError.js";
import type { ConnectionFormApi } from "./useConnectionForm.js";

interface ConnectionRegionFieldProps {
  form: ConnectionFormApi;
  markRegionEdited(): void;
}

export function ConnectionRegionField({
  form,
  markRegionEdited,
}: ConnectionRegionFieldProps): ReactElement {
  return (
    <form.Field name="region">
      {(field) => {
        const errorId = "connection-region-error";
        const invalid = connectionFieldHasError(field.state.meta.errors);
        return (
          <Field className="connection-field" data-invalid={invalid || undefined}>
            <FieldLabel htmlFor="connection-region">Region</FieldLabel>
            <Input
              aria-describedby={invalid ? errorId : undefined}
              aria-invalid={invalid || undefined}
              aria-label="Region"
              id="connection-region"
              name={field.name}
              placeholder="us-east-1"
              required
              value={field.state.value}
              onChange={(event) => {
                markRegionEdited();
                field.handleChange(event.currentTarget.value);
              }}
            />
            <ConnectionFieldError errors={field.state.meta.errors} id={errorId} />
          </Field>
        );
      }}
    </form.Field>
  );
}
