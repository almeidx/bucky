import type { ReactElement } from "react";
import { ConnectionBucketsSection } from "./ConnectionBucketsSection.js";
import { ConnectionCredentialsSection } from "./ConnectionCredentialsSection.js";
import { ConnectionEndpointSection } from "./ConnectionEndpointSection.js";
import { ConnectionSecuritySection } from "./ConnectionSecuritySection.js";
import type { ConnectionFormValues } from "./connectionFormTypes.js";
import type { ConnectionFormViewState } from "./connectionFormViewState.js";
import type { ConnectionFormApi } from "./useConnectionForm.js";

interface ConnectionFormFieldGroupsProps {
  form: ConnectionFormApi;
  values: ConnectionFormValues;
  viewState: ConnectionFormViewState;
  applyProviderTemplate(provider: ConnectionFormValues["provider"]): void;
  markAddressingEdited(): void;
  markEndpointEdited(): void;
  markRegionEdited(): void;
}

export function ConnectionFormFieldGroups({
  form,
  values,
  viewState,
  applyProviderTemplate,
  markAddressingEdited,
  markEndpointEdited,
  markRegionEdited,
}: ConnectionFormFieldGroupsProps): ReactElement {
  return (
    <>
      <ConnectionEndpointSection
        form={form}
        applyProviderTemplate={applyProviderTemplate}
        markAddressingEdited={markAddressingEdited}
        markEndpointEdited={markEndpointEdited}
        markRegionEdited={markRegionEdited}
      />
      <ConnectionCredentialsSection
        form={form}
        missingCredentialPair={viewState.missingCredentialPair}
        requiresCredentialPair={viewState.requiresCredentialPair}
      />
      <ConnectionSecuritySection
        acceptedHttpWarning={values.acceptedHttpWarning}
        acceptedTlsWarning={values.acceptedTlsWarning}
        form={form}
        requiresHttpWarning={viewState.requiresHttpWarning}
        requiresTlsWarning={viewState.requiresTlsWarning}
        skipTlsVerify={values.skipTlsVerify}
      />
      <ConnectionBucketsSection form={form} />
    </>
  );
}
