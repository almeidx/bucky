import { useState, type ReactElement } from "react";
import { getProviderTemplate, PROVIDER_TEMPLATES } from "../../../../shared/providers.js";
import { Field, FieldDescription, FieldLabel } from "../ui/field.js";
import { NativeSelect, NativeSelectOption } from "../ui/native-select.js";
import type { ProviderTemplateFieldUpdates } from "./connectionFormInitialState.js";
import { ConnectionProviderTemplateFeedback } from "./ConnectionProviderTemplateFeedback.js";
import type { ConnectionFormValues } from "./connectionFormTypes.js";
import type { ConnectionFormApi } from "./useConnectionForm.js";

interface ConnectionProviderFieldProps {
  form: ConnectionFormApi;
  isCreatingConnection: boolean;
  applyProviderTemplate(provider: ConnectionFormValues["provider"]): ProviderTemplateFieldUpdates;
}

export function ConnectionProviderField({
  form,
  isCreatingConnection,
  applyProviderTemplate,
}: ConnectionProviderFieldProps): ReactElement {
  const [templateUpdates, setTemplateUpdates] = useState<ProviderTemplateFieldUpdates>();

  return (
    <form.Field name="provider">
      {(field) => {
        const template = getProviderTemplate(field.state.value);
        return (
          <>
            <Field>
              <FieldLabel htmlFor="connection-provider">Provider</FieldLabel>
              <NativeSelect
                aria-describedby="connection-provider-description"
                className="w-full"
                id="connection-provider"
                name={field.name}
                value={field.state.value}
                onChange={(event) => {
                  const nextProvider = event.currentTarget
                    .value as ConnectionFormValues["provider"];
                  field.handleChange(nextProvider);
                  setTemplateUpdates(applyProviderTemplate(nextProvider));
                }}
              >
                {PROVIDER_TEMPLATES.map((providerTemplate) => (
                  <NativeSelectOption key={providerTemplate.id} value={providerTemplate.id}>
                    {providerTemplate.name}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
              <FieldDescription id="connection-provider-description">
                {isCreatingConnection && !templateUpdates
                  ? `The initial template sets Region to ${template.regionHint} and Addressing style to ${template.addressingHint === "path" ? "Path-style" : "Virtual-hosted"}; Endpoint URL starts empty.`
                  : template.notes}{" "}
                Switching providers sets only untouched Endpoint URL, Region, and Addressing style
                values.
              </FieldDescription>
            </Field>
            <ConnectionProviderTemplateFeedback
              provider={field.state.value}
              updates={templateUpdates}
            />
          </>
        );
      }}
    </form.Field>
  );
}
