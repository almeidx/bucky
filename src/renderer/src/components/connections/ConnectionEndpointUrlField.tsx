import type { ReactElement } from "react";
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
        const errorId = "connection-endpoint-url-error";
        const invalid = connectionFieldHasError(field.state.meta.errors);
        return (
          <label className="connection-field span-2" htmlFor="connection-endpoint-url">
            <span>Endpoint URL</span>
            <Input
              aria-describedby={invalid ? errorId : undefined}
              aria-invalid={invalid || undefined}
              aria-label="Endpoint URL"
              id="connection-endpoint-url"
              name={field.name}
              placeholder="https://s3.example.com"
              required
              value={field.state.value}
              onChange={(event) => {
                markEndpointEdited();
                field.handleChange(event.currentTarget.value);
              }}
            />
            <ConnectionFieldError errors={field.state.meta.errors} id={errorId} />
          </label>
        );
      }}
    </form.Field>
  );
}
