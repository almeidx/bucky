import { useForm } from "@tanstack/react-form";
import { useState } from "react";
import type { ConnectionMetadata } from "../../../../shared/types.js";
import {
  connectionFormDefaultValues,
  initialConnectionFormEditedFields,
  providerTemplateFieldUpdates,
  type ProviderTemplateFieldUpdates,
} from "./connectionFormInitialState.js";
import { validateConnectionFormSubmit } from "./connectionFormSubmitValidation.js";
import type { ConnectionFormValues } from "./connectionFormTypes.js";
import type { ConnectionFormSecurityOptions } from "./connectionFormViewState.js";

interface UseConnectionFormOptions {
  connection?: ConnectionMetadata;
  draft?: ConnectionFormValues;
  onSubmit(values: ConnectionFormValues): Promise<void>;
  onSubmitInvalid(values: ConnectionFormValues): void;
  securityOptions: ConnectionFormSecurityOptions;
}

export function useConnectionForm({
  connection,
  draft,
  onSubmit,
  onSubmitInvalid,
  securityOptions,
}: UseConnectionFormOptions) {
  const initialEditedFields = initialConnectionFormEditedFields(connection);
  const [endpointEdited, setEndpointEdited] = useState(initialEditedFields.endpoint);
  const [regionEdited, setRegionEdited] = useState(initialEditedFields.region);
  const [addressingEdited, setAddressingEdited] = useState(initialEditedFields.addressing);
  const form = useForm({
    defaultValues: draft ?? connectionFormDefaultValues(connection),
    onSubmit: async ({ value }) => {
      await onSubmit(value);
    },
    onSubmitInvalid: ({ value }) => onSubmitInvalid(value),
    validators: {
      onSubmit: ({ value }) => validateConnectionFormSubmit(value, connection, securityOptions),
    },
  });

  function applyProviderTemplate(
    provider: ConnectionFormValues["provider"],
  ): ProviderTemplateFieldUpdates {
    const updates = providerTemplateFieldUpdates(provider, {
      addressing: addressingEdited,
      endpoint: endpointEdited,
      region: regionEdited,
    });
    if (updates.endpoint !== undefined) {
      form.setFieldValue("endpoint", updates.endpoint);
    }
    if (updates.region !== undefined) {
      form.setFieldValue("region", updates.region);
    }
    if (updates.addressing !== undefined) {
      form.setFieldValue("addressing", updates.addressing);
    }
    return updates;
  }

  return {
    form,
    applyProviderTemplate,
    markAddressingEdited: () => setAddressingEdited(true),
    markEndpointEdited: () => setEndpointEdited(true),
    markRegionEdited: () => setRegionEdited(true),
  };
}

export type ConnectionFormApi = ReturnType<typeof useConnectionForm>["form"];
