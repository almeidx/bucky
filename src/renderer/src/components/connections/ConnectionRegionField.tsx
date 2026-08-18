import type { ReactElement } from "react";
import { Field, FieldDescription, FieldLabel } from "../ui/field.js";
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
        const descriptionId = "connection-region-description";
        const errorId = "connection-region-error";
        const invalid = connectionFieldHasError(field.state.meta.errors);
        return (
          <Field data-invalid={invalid || undefined}>
            <FieldLabel
              className="after:ml-0.5 after:text-destructive after:content-['*']"
              htmlFor="connection-region"
            >
              Region
            </FieldLabel>
            <Input
              aria-describedby={`${descriptionId}${invalid ? ` ${errorId}` : ""}`}
              aria-invalid={invalid || undefined}
              autoCapitalize="none"
              autoCorrect="off"
              id="connection-region"
              name={field.name}
              placeholder="us-east-1"
              required
              spellCheck={false}
              value={field.state.value}
              onChange={(event) => {
                markRegionEdited();
                field.handleChange(event.currentTarget.value);
              }}
            />
            <FieldDescription id={descriptionId}>Used to sign requests.</FieldDescription>
            <ConnectionFieldError errors={field.state.meta.errors} id={errorId} />
          </Field>
        );
      }}
    </form.Field>
  );
}
