import type { ReactElement } from "react";
import { FieldGroup, FieldSeparator } from "../ui/field.js";
import { ConnectionBucketsSection } from "./ConnectionBucketsSection.js";
import { ConnectionCredentialsSection } from "./ConnectionCredentialsSection.js";
import { ConnectionEndpointSection } from "./ConnectionEndpointSection.js";
import { ConnectionSecuritySection } from "./ConnectionSecuritySection.js";
import type { ConnectionFormValues } from "./connectionFormTypes.js";
import type { ConnectionFormViewState } from "./connectionFormViewState.js";
import type { ConnectionFormApi } from "./useConnectionForm.js";

interface ConnectionFormFieldGroupsProps {
  form: ConnectionFormApi;
  showPlaintextConsentError: boolean;
  values: ConnectionFormValues;
  viewState: ConnectionFormViewState;
  applyProviderTemplate(provider: ConnectionFormValues["provider"]): void;
  markAddressingEdited(): void;
  markEndpointEdited(): void;
  markRegionEdited(): void;
}

export function ConnectionFormFieldGroups({
  form,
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
