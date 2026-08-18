import type { ReactElement } from "react";
import { Field, FieldDescription, FieldLabel } from "../ui/field.js";
import { Input } from "../ui/input.js";
import { ConnectionFieldError, connectionFieldHasError } from "./ConnectionFieldError.js";
import type { ConnectionFormApi } from "./useConnectionForm.js";

interface ConnectionEndpointUrlFieldProps {
  form: ConnectionFormApi;
  markEndpointEdited(): void;
}

export function ConnectionEndpointUrlField({
  form,
  markEndpointEdited,
}: ConnectionEndpointUrlFieldProps): ReactElement {
  return (
    <form.Field name="endpoint">
      {(field) => {
        const descriptionId = "connection-endpoint-url-description";
        const errorId = "connection-endpoint-url-error";
        const invalid = connectionFieldHasError(field.state.meta.errors);
        return (
          <Field className="@xl/field-group:col-span-2" data-invalid={invalid || undefined}>
            <FieldLabel
              className="after:ml-0.5 after:text-destructive after:content-['*']"
              htmlFor="connection-endpoint-url"
            >
              Endpoint URL
            </FieldLabel>
            <Input
              aria-describedby={`${descriptionId}${invalid ? ` ${errorId}` : ""}`}
              aria-invalid={invalid || undefined}
              autoCapitalize="none"
              autoCorrect="off"
              id="connection-endpoint-url"
              inputMode="url"
              name={field.name}
              placeholder="https://s3.example.com"
              required
              spellCheck={false}
              value={field.state.value}
              onChange={(event) => {
                markEndpointEdited();
                field.handleChange(event.currentTarget.value);
              }}
            />
            <FieldDescription id={descriptionId}>Include http:// or https://.</FieldDescription>
            <ConnectionFieldError errors={field.state.meta.errors} id={errorId} />
          </Field>
        );
      }}
    </form.Field>
  );
}
