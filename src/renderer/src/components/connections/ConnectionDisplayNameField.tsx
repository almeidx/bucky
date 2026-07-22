import type { ReactElement } from "react";
import { Field, FieldLabel } from "../ui/field.js";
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
        const errorId = "connection-display-name-error";
        const invalid = connectionFieldHasError(field.state.meta.errors);
        return (
          <Field className="connection-field" data-invalid={invalid || undefined}>
            <FieldLabel htmlFor="connection-display-name">Display name</FieldLabel>
            <Input
              aria-describedby={invalid ? errorId : undefined}
              aria-invalid={invalid || undefined}
              aria-label="Display name"
              id="connection-display-name"
              name={field.name}
              placeholder="Production backups"
              required
              value={field.state.value}
              onChange={(event) => field.handleChange(event.currentTarget.value)}
            />
            <ConnectionFieldError errors={field.state.meta.errors} id={errorId} />
          </Field>
        );
      }}
    </form.Field>
  );
}
