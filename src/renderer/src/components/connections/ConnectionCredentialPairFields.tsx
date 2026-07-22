import type { ReactElement } from "react";
import { Field, FieldGroup, FieldLabel } from "../ui/field.js";
import { Input } from "../ui/input.js";
import { ConnectionFieldError, connectionFieldHasError } from "./ConnectionFieldError.js";
import type { ConnectionFormApi } from "./useConnectionForm.js";

interface ConnectionCredentialPairFieldsProps {
  form: ConnectionFormApi;
  requiresCredentialPair: boolean;
}

export function ConnectionCredentialPairFields({
  form,
  requiresCredentialPair,
}: ConnectionCredentialPairFieldsProps): ReactElement {
  return (
    <FieldGroup className="connection-field-grid">
      <form.Field name="accessKeyId">
        {(field) => {
          const errorId = "connection-access-key-id-error";
          const invalid = connectionFieldHasError(field.state.meta.errors);
          return (
            <Field className="connection-field" data-invalid={invalid || undefined}>
              <FieldLabel htmlFor="connection-access-key-id">Access key ID</FieldLabel>
              <Input
                aria-describedby={invalid ? errorId : undefined}
                aria-invalid={invalid || undefined}
                aria-label="Access key ID"
                id="connection-access-key-id"
                name={field.name}
                placeholder="Access key ID"
                required={requiresCredentialPair}
                value={field.state.value}
                onChange={(event) => field.handleChange(event.currentTarget.value)}
              />
              <ConnectionFieldError errors={field.state.meta.errors} id={errorId} />
            </Field>
          );
        }}
      </form.Field>
      <form.Field name="secretAccessKey">
        {(field) => {
          const errorId = "connection-secret-access-key-error";
          const invalid = connectionFieldHasError(field.state.meta.errors);
          return (
            <Field className="connection-field" data-invalid={invalid || undefined}>
              <FieldLabel htmlFor="connection-secret-access-key">Secret access key</FieldLabel>
              <Input
                aria-describedby={invalid ? errorId : undefined}
                aria-invalid={invalid || undefined}
                aria-label="Secret access key"
                id="connection-secret-access-key"
                name={field.name}
                placeholder="Secret access key"
                required={requiresCredentialPair}
                type="password"
                value={field.state.value}
                onChange={(event) => field.handleChange(event.currentTarget.value)}
              />
              <ConnectionFieldError errors={field.state.meta.errors} id={errorId} />
            </Field>
          );
        }}
      </form.Field>
    </FieldGroup>
  );
}
