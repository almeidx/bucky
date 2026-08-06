import type { ReactElement } from "react";
import { FieldDescription, FieldLegend, FieldSet } from "../ui/field.js";
import { ConnectionCustomCaBundleField } from "./ConnectionCustomCaBundleField.js";
import { ConnectionSecurityCheckFields } from "./ConnectionSecurityCheckFields.js";
import { ConnectionSecurityWarnings } from "./ConnectionSecurityWarnings.js";
import type { ConnectionFormApi } from "./useConnectionForm.js";

interface ConnectionSecuritySectionProps {
  form: ConnectionFormApi;
  acceptPlaintextStorage: boolean;
  requiresHttpWarning: boolean;
  requiresPlaintextConsent: boolean;
  acceptedHttpWarning: boolean;
  requiresTlsWarning: boolean;
  acceptedTlsWarning: boolean;
  skipTlsVerify: boolean;
  showPlaintextConsentError: boolean;
}

export function ConnectionSecuritySection({
  form,
  acceptPlaintextStorage,
  requiresHttpWarning,
  requiresPlaintextConsent,
  acceptedHttpWarning,
  requiresTlsWarning,
  acceptedTlsWarning,
  skipTlsVerify,
  showPlaintextConsentError,
}: ConnectionSecuritySectionProps): ReactElement {
  return (
    <FieldSet>
      <FieldLegend>Security</FieldLegend>
      <FieldDescription>
        Review transport safeguards and credential storage warnings.
      </FieldDescription>
      <ConnectionCustomCaBundleField form={form} />
      <ConnectionSecurityCheckFields
        acceptPlaintextStorage={acceptPlaintextStorage}
        form={form}
        requiresHttpWarning={requiresHttpWarning}
        requiresTlsWarning={requiresTlsWarning}
        requiresPlaintextConsent={requiresPlaintextConsent}
        showPlaintextConsentError={showPlaintextConsentError}
      />
      <ConnectionSecurityWarnings
        acceptedHttpWarning={acceptedHttpWarning}
        acceptedTlsWarning={acceptedTlsWarning}
        requiresHttpWarning={requiresHttpWarning}
        requiresTlsWarning={requiresTlsWarning}
        skipTlsVerify={skipTlsVerify}
      />
    </FieldSet>
  );
}
