import { ReactElement } from "react";
import { KeyRound, ShieldAlert } from "lucide-react";
import { ConnectionCredentialPairFields } from "./ConnectionCredentialPairFields.js";
import { ConnectionSessionCredentialFields } from "./ConnectionSessionCredentialFields.js";
import type { ConnectionFormApi } from "./useConnectionForm.js";

interface ConnectionCredentialsSectionProps {
  form: ConnectionFormApi;
  missingCredentialPair: boolean;
  requiresCredentialPair: boolean;
}

export function ConnectionCredentialsSection({
  form,
  missingCredentialPair,
  requiresCredentialPair,
}: ConnectionCredentialsSectionProps): ReactElement {
  return (
    <section className="connection-section">
      <h3>
        <KeyRound />
        Credentials
      </h3>
      <ConnectionCredentialPairFields form={form} requiresCredentialPair={requiresCredentialPair} />
      {missingCredentialPair && (
        <div className="inline-warning">
          <ShieldAlert />
          Enter both access key ID and secret access key to replace stored credentials.
        </div>
      )}
      <ConnectionSessionCredentialFields form={form} />
    </section>
  );
}
