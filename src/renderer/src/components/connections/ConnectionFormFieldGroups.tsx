import type { ReactElement } from "react";
import { FieldGroup, FieldSeparator } from "../ui/field.js";
import { ConnectionBucketsSection } from "./ConnectionBucketsSection.js";
import { ConnectionCredentialsSection } from "./ConnectionCredentialsSection.js";
import { ConnectionEndpointSection } from "./ConnectionEndpointSection.js";
import { ConnectionSecuritySection } from "./ConnectionSecuritySection.js";
import type { ProviderTemplateFieldUpdates } from "./connectionFormInitialState.js";
import type { ConnectionFormValues } from "./connectionFormTypes.js";
import type { ConnectionFormViewState } from "./connectionFormViewState.js";
import type { ConnectionFormApi } from "./useConnectionForm.js";

interface ConnectionFormFieldGroupsProps {
  form: ConnectionFormApi;
  isCreatingConnection: boolean;
  showPlaintextConsentError: boolean;
  values: ConnectionFormValues;
  viewState: ConnectionFormViewState;
  applyProviderTemplate(provider: ConnectionFormValues["provider"]): ProviderTemplateFieldUpdates;
  markAddressingEdited(): void;
  markEndpointEdited(): void;
  markRegionEdited(): void;
}

export function ConnectionFormFieldGroups({
  form,
  isCreatingConnection,
  showPlaintextConsentError,
  values,
  viewState,
  applyProviderTemplate,
  markAddressingEdited,
  markEndpointEdited,
  markRegionEdited,
}: ConnectionFormFieldGroupsProps): ReactElement {
  return (
    <FieldGroup>
      <ConnectionEndpointSection
        form={form}
        isCreatingConnection={isCreatingConnection}
        applyProviderTemplate={applyProviderTemplate}
        markAddressingEdited={markAddressingEdited}
        markEndpointEdited={markEndpointEdited}
        markRegionEdited={markRegionEdited}
      />
      <FieldSeparator />
      <ConnectionCredentialsSection
        form={form}
        missingCredentialPair={viewState.missingCredentialPair}
        requiresCredentialPair={viewState.requiresCredentialPair}
      />
      <FieldSeparator />
      <ConnectionSecuritySection
        acceptedHttpWarning={values.acceptedHttpWarning}
        acceptedTlsWarning={values.acceptedTlsWarning}
        acceptPlaintextStorage={values.acceptPlaintextStorage}
        form={form}
        requiresHttpWarning={viewState.requiresHttpWarning}
        requiresTlsWarning={viewState.requiresTlsWarning}
        requiresPlaintextConsent={viewState.requiresPlaintextConsent}
        skipTlsVerify={values.skipTlsVerify}
        showPlaintextConsentError={showPlaintextConsentError && !values.acceptPlaintextStorage}
      />
      <FieldSeparator />
      <ConnectionBucketsSection form={form} />
    </FieldGroup>
  );
}
