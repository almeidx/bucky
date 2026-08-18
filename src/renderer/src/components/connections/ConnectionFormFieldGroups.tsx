import type { ReactElement } from "react";
import type { ConnectionMetadata } from "../../../../shared/types.js";
import { FieldGroup, FieldLegend, FieldSeparator, FieldSet } from "../ui/field.js";
import { ConnectionBucketsSection } from "./ConnectionBucketsSection.js";
import { ConnectionCredentialsSection } from "./ConnectionCredentialsSection.js";
import { ConnectionEndpointSection } from "./ConnectionEndpointSection.js";
import { ConnectionSecuritySection } from "./ConnectionSecuritySection.js";
import type { ProviderTemplateFieldUpdates } from "./connectionFormInitialState.js";
import type { ConnectionFormValues } from "./connectionFormTypes.js";
import type { ConnectionFormViewState } from "./connectionFormViewState.js";
import type { ConnectionFormApi } from "./useConnectionForm.js";

interface ConnectionFormFieldGroupsProps {
  connection?: ConnectionMetadata;
  disabled: boolean;
  form: ConnectionFormApi;
  focusPlaintextConsent: boolean;
  values: ConnectionFormValues;
  viewState: ConnectionFormViewState;
  applyProviderTemplate(provider: ConnectionFormValues["provider"]): ProviderTemplateFieldUpdates;
  markAddressingEdited(): void;
  markEndpointEdited(): void;
  markRegionEdited(): void;
}

export function ConnectionFormFieldGroups({
  connection,
  disabled,
  form,
  focusPlaintextConsent,
  values,
  viewState,
  applyProviderTemplate,
  markAddressingEdited,
  markEndpointEdited,
  markRegionEdited,
}: ConnectionFormFieldGroupsProps): ReactElement {
  return (
    <FieldSet disabled={disabled}>
      <FieldLegend className="sr-only">Connection settings</FieldLegend>
      <FieldGroup>
        <ConnectionEndpointSection
          form={form}
          applyProviderTemplate={applyProviderTemplate}
          markAddressingEdited={markAddressingEdited}
          markEndpointEdited={markEndpointEdited}
          markRegionEdited={markRegionEdited}
        />
        <FieldSeparator />
        <ConnectionCredentialsSection
          editingConnection={Boolean(connection)}
          form={form}
          missingCredentialPair={viewState.missingCredentialPair}
          replacingCredentials={viewState.replacingCredentials}
          requiresCredentialPair={viewState.requiresCredentialPair}
        />
        <FieldSeparator />
        <ConnectionSecuritySection
          acceptedHttpWarning={values.acceptedHttpWarning}
          acceptedTlsWarning={values.acceptedTlsWarning}
          acceptPlaintextStorage={values.acceptPlaintextStorage}
          customCaBundlePath={values.customCaBundlePath}
          disabled={disabled}
          focusPlaintextConsent={focusPlaintextConsent && !values.acceptPlaintextStorage}
          form={form}
          requiresHttpWarning={viewState.requiresHttpWarning}
          requiresTlsWarning={viewState.requiresTlsWarning}
          requiresPlaintextConsent={viewState.requiresPlaintextConsent}
          skipTlsVerify={values.skipTlsVerify}
          usesPlaintextStorage={connection?.secretStorage === "plaintext"}
        />
        <FieldSeparator />
        <ConnectionBucketsSection form={form} />
      </FieldGroup>
    </FieldSet>
  );
}
