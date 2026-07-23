import { ReactElement } from "react";
import { KeyRound, ShieldAlert } from "lucide-react";
import { Alert, AlertDescription } from "../ui/alert.js";
import { FieldLegend, FieldSet } from "../ui/field.js";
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
    <FieldSet>
      <FieldLegend>
        <KeyRound data-icon="inline-start" />
        Credentials
      </FieldLegend>
      <ConnectionCredentialPairFields form={form} requiresCredentialPair={requiresCredentialPair} />
      {missingCredentialPair && (
        <Alert>
          <ShieldAlert data-icon="inline-start" />
          <AlertDescription>
            Enter both access key ID and secret access key to replace stored credentials.
          </AlertDescription>
        </Alert>
      )}
      <ConnectionSessionCredentialFields form={form} />
    </FieldSet>
  );
}
