import type { ReactElement } from "react";
import { Checkbox } from "#components/ui/checkbox";
import { Field, FieldContent, FieldGroup, FieldLabel } from "../ui/field.js";
import { ConnectionFieldError, connectionFieldHasError } from "./ConnectionFieldError.js";
import type { ConnectionFormApi } from "./useConnectionForm.js";

interface ConnectionSecurityCheckFieldsProps {
  form: ConnectionFormApi;
  requiresHttpWarning: boolean;
}

export function ConnectionSecurityCheckFields({
  form,
  requiresHttpWarning,
}: ConnectionSecurityCheckFieldsProps): ReactElement {
  return (
    <FieldGroup className="grid grid-cols-1 gap-4 sm:col-span-2 sm:grid-cols-2">
      <form.Field name="skipTlsVerify">
        {(field) => (
          <Field orientation="horizontal">
            <Checkbox
              aria-label="Skip TLS verification"
              checked={field.state.value}
              id="connection-skip-tls-verify"
              name={field.name}
              onCheckedChange={(checked) => field.handleChange(checked)}
            />
            <FieldContent>
              <FieldLabel htmlFor="connection-skip-tls-verify">Skip TLS verification</FieldLabel>
            </FieldContent>
          </Field>
        )}
      </form.Field>
      <form.Field name="acceptedHttpWarning">
        {(field) => {
          const errorId = "connection-accept-http-warning-error";
          const invalid = connectionFieldHasError(field.state.meta.errors);
          return (
            <Field data-invalid={invalid || undefined} orientation="horizontal">
              <Checkbox
                aria-describedby={invalid ? errorId : undefined}
                aria-invalid={invalid || undefined}
                aria-label="Accept HTTP credential warning"
                checked={field.state.value}
                id="connection-accept-http-warning"
                name={field.name}
                required={requiresHttpWarning}
                onCheckedChange={(checked) => field.handleChange(checked)}
              />
              <FieldContent>
                <FieldLabel htmlFor="connection-accept-http-warning">
                  Accept HTTP credential warning
                </FieldLabel>
                <ConnectionFieldError errors={field.state.meta.errors} id={errorId} />
              </FieldContent>
            </Field>
          );
        }}
      </form.Field>
    </FieldGroup>
  );
}
