import type { ReactElement } from "react";
import { ShieldAlert } from "lucide-react";
import { FieldLegend, FieldSet } from "../ui/field.js";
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
      <FieldLegend>
        <ShieldAlert data-icon="inline-start" />
        Security
      </FieldLegend>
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
