import type { ReactElement } from "react";
import { Field, FieldDescription, FieldLabel } from "../ui/field.js";
import { NativeSelect, NativeSelectOption } from "../ui/native-select.js";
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
        <Field>
          <FieldLabel htmlFor="connection-addressing-style">Addressing style</FieldLabel>
          <NativeSelect
            aria-describedby="connection-addressing-style-description"
            className="w-full"
            id="connection-addressing-style"
            name={field.name}
            value={field.state.value}
            onChange={(event) => {
              markAddressingEdited();
              field.handleChange(event.currentTarget.value as ConnectionFormValues["addressing"]);
            }}
          >
            <NativeSelectOption value="path">Path-style</NativeSelectOption>
            <NativeSelectOption value="virtual">Virtual-hosted</NativeSelectOption>
          </NativeSelect>
          <FieldDescription id="connection-addressing-style-description">
            Use path-style when the provider does not support virtual-hosted buckets.
          </FieldDescription>
        </Field>
      )}
    </form.Field>
  );
}
