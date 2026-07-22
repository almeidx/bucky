import type { ReactElement } from "react";
import { Field, FieldLabel } from "../ui/field.js";
import { NativeSelect } from "../ui/native-select.js";
import type { ConnectionFormValues } from "./connectionFormTypes.js";
import type { ConnectionFormApi } from "./useConnectionForm.js";

interface ConnectionAddressingFieldProps {
  form: ConnectionFormApi;
  markAddressingEdited(): void;
}

export function ConnectionAddressingField({
  form,
  markAddressingEdited,
}: ConnectionAddressingFieldProps): ReactElement {
  return (
    <form.Field name="addressing">
      {(field) => (
        <Field className="connection-field">
          <FieldLabel htmlFor="connection-addressing-style">Addressing style</FieldLabel>
          <NativeSelect
            aria-label="Addressing style"
            id="connection-addressing-style"
            name={field.name}
            value={field.state.value}
            onChange={(event) => {
              markAddressingEdited();
              field.handleChange(event.currentTarget.value as ConnectionFormValues["addressing"]);
            }}
          >
            <option value="path">Path-style</option>
            <option value="virtual">Virtual-hosted</option>
          </NativeSelect>
        </Field>
      )}
    </form.Field>
  );
}
