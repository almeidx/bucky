import type { ReactElement } from "react";
import { ShieldAlert } from "lucide-react";
import { Alert, AlertDescription } from "../ui/alert.js";

interface ConnectionSecurityWarningsProps {
  acceptedHttpWarning: boolean;
  acceptedTlsWarning: boolean;
  requiresHttpWarning: boolean;
  requiresTlsWarning: boolean;
  skipTlsVerify: boolean;
}

export function ConnectionSecurityWarnings({
  acceptedHttpWarning,
  acceptedTlsWarning,
  requiresHttpWarning,
  requiresTlsWarning,
  skipTlsVerify,
}: ConnectionSecurityWarningsProps): ReactElement {
  return (
    <>
      {skipTlsVerify && (!requiresTlsWarning || !acceptedTlsWarning) && (
        <Alert>
          <ShieldAlert data-icon="inline-start" />
          <AlertDescription>
            TLS certificate verification is disabled. Prefer a custom CA bundle whenever possible.
          </AlertDescription>
        </Alert>
      )}
      {requiresHttpWarning && !acceptedHttpWarning && (
        <Alert>
          <ShieldAlert data-icon="inline-start" />
          <AlertDescription>Credentials will be sent over unencrypted HTTP.</AlertDescription>
        </Alert>
      )}
    </>
  );
}
