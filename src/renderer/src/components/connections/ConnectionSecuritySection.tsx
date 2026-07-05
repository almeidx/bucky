import type { ReactElement } from "react";
import { ShieldAlert } from "lucide-react";
import { ConnectionCustomCaBundleField } from "./ConnectionCustomCaBundleField.js";
import { ConnectionSecurityCheckFields } from "./ConnectionSecurityCheckFields.js";
import { ConnectionSecurityWarnings } from "./ConnectionSecurityWarnings.js";
import type { ConnectionFormApi } from "./useConnectionForm.js";

interface ConnectionSecuritySectionProps {
  form: ConnectionFormApi;
  requiresHttpWarning: boolean;
  acceptedHttpWarning: boolean;
  skipTlsVerify: boolean;
}

export function ConnectionSecuritySection({
  form,
  requiresHttpWarning,
  acceptedHttpWarning,
  skipTlsVerify,
}: ConnectionSecuritySectionProps): ReactElement {
  return (
    <section className="connection-section">
      <h3>
        <ShieldAlert />
        Security
      </h3>
      <ConnectionCustomCaBundleField form={form} />
      <ConnectionSecurityCheckFields form={form} requiresHttpWarning={requiresHttpWarning} />
      <ConnectionSecurityWarnings
        acceptedHttpWarning={acceptedHttpWarning}
        requiresHttpWarning={requiresHttpWarning}
        skipTlsVerify={skipTlsVerify}
      />
    </section>
  );
}
