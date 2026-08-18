import type { ReactElement } from "react";
import { Field, FieldDescription, FieldLabel } from "../ui/field.js";
import { Input } from "../ui/input.js";
import { ConnectionFieldError, connectionFieldHasError } from "./ConnectionFieldError.js";
import type { ConnectionFormApi } from "./useConnectionForm.js";

interface ConnectionDisplayNameFieldProps {
  form: ConnectionFormApi;
}

export function ConnectionDisplayNameField({
  form,
}: ConnectionDisplayNameFieldProps): ReactElement {
  return (
    <form.Field name="displayName">
      {(field) => {
        const descriptionId = "connection-display-name-description";
        const errorId = "connection-display-name-error";
        const invalid = connectionFieldHasError(field.state.meta.errors);
        return (
          <Field data-invalid={invalid || undefined}>
            <FieldLabel htmlFor="connection-display-name">Display name</FieldLabel>
            <Input
              aria-describedby={`${descriptionId}${invalid ? ` ${errorId}` : ""}`}
              aria-invalid={invalid || undefined}
              id="connection-display-name"
              name={field.name}
              placeholder="Production backups"
              required
              value={field.state.value}
              onChange={(event) => field.handleChange(event.currentTarget.value)}
            />
            <FieldDescription id={descriptionId}>
              Required. Shown in Bucky when choosing this connection.
            </FieldDescription>
            <ConnectionFieldError errors={field.state.meta.errors} id={errorId} />
          </Field>
        );
      }}
    </form.Field>
  );
}
