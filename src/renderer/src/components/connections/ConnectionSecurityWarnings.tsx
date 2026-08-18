import type { ReactElement, ReactNode } from "react";
import { ShieldAlert } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "../ui/alert.js";

export const CONNECTION_TLS_WARNING_DESCRIPTION_ID = "connection-tls-warning-description";
export const CONNECTION_HTTP_WARNING_DESCRIPTION_ID = "connection-http-warning-description";
export const CONNECTION_PLAINTEXT_WARNING_DESCRIPTION_ID =
  "connection-plaintext-warning-description";

interface ConnectionSecurityWarningsProps {
  acceptPlaintextStorage?: boolean;
  acceptedHttpWarning: boolean;
  acceptedTlsWarning: boolean;
  customCaBundlePath?: string;
  httpAcceptance?: ReactNode;
  plaintextAcceptance?: ReactNode;
  reactivePlaintextConsent?: boolean;
  requiresHttpWarning: boolean;
  requiresPlaintextConsent?: boolean;
  requiresTlsWarning: boolean;
  skipTlsVerify: boolean;
  tlsAcceptance?: ReactNode;
  usesPlaintextStorage?: boolean;
}

export function ConnectionSecurityWarnings({
  acceptPlaintextStorage = false,
  acceptedHttpWarning,
  acceptedTlsWarning,
  customCaBundlePath = "",
  httpAcceptance,
  plaintextAcceptance,
  reactivePlaintextConsent = false,
  requiresHttpWarning,
  requiresPlaintextConsent = false,
  requiresTlsWarning,
  skipTlsVerify,
  tlsAcceptance,
  usesPlaintextStorage = false,
}: ConnectionSecurityWarningsProps): ReactElement {
  const customCaConfigured = Boolean(customCaBundlePath.trim());
  return (
    <>
      {skipTlsVerify && (
        <Alert
          aria-label={
            requiresTlsWarning && acceptedTlsWarning
              ? "TLS verification risk accepted"
              : "TLS verification disabled"
          }
          variant="destructive"
        >
          <ShieldAlert aria-hidden="true" />
          <AlertTitle>
            {requiresTlsWarning && acceptedTlsWarning
              ? "TLS verification risk accepted"
              : "TLS verification is off"}
          </AlertTitle>
          <AlertDescription className="flex flex-col gap-3">
            <span id={CONNECTION_TLS_WARNING_DESCRIPTION_ID}>
              Server certificates will not be verified, so an intercepted connection may expose
              credentials or data. Use a trusted custom CA bundle instead whenever possible.
              {customCaConfigured &&
                " The configured CA bundle cannot protect this connection while verification is off."}
            </span>
            {tlsAcceptance}
          </AlertDescription>
        </Alert>
      )}
      {requiresHttpWarning && (
        <Alert
          aria-label={
            acceptedHttpWarning
              ? "Unencrypted credential transport accepted"
              : "Unencrypted credential transport"
          }
          variant="destructive"
        >
          <ShieldAlert aria-hidden="true" />
          <AlertTitle>
            {acceptedHttpWarning
              ? "HTTP credential risk accepted"
              : "Credentials will be sent without encryption"}
          </AlertTitle>
          <AlertDescription className="flex flex-col gap-3">
            <span id={CONNECTION_HTTP_WARNING_DESCRIPTION_ID}>
              This HTTP endpoint sends credentials and data without transport encryption. Use an
              HTTPS endpoint before saving whenever possible.
              {customCaConfigured && " A custom CA bundle does not protect an HTTP endpoint."}
            </span>
            {httpAcceptance}
          </AlertDescription>
        </Alert>
      )}
      {requiresPlaintextConsent && (
        <Alert
          aria-label={
            acceptPlaintextStorage
              ? "Plaintext credential storage accepted"
              : "Plaintext credential storage required"
          }
          variant="destructive"
        >
          <ShieldAlert aria-hidden="true" />
          <AlertTitle>
            {acceptPlaintextStorage
              ? "Plaintext credential storage accepted"
              : "Plaintext credential storage is required"}
          </AlertTitle>
          <AlertDescription className="flex flex-col gap-3">
            <span id={CONNECTION_PLAINTEXT_WARNING_DESCRIPTION_ID}>
              {reactivePlaintextConsent
                ? "Secure storage rejected this save. Nothing was stored, and your entered credentials remain in the form. "
                : "Secure credential storage is unavailable for this credential save. "}
              Continuing stores the credentials unencrypted in Bucky&apos;s local config file, where
              anyone with file access can read them.
            </span>
            {plaintextAcceptance}
          </AlertDescription>
        </Alert>
      )}
      {usesPlaintextStorage && !requiresPlaintextConsent && (
        <Alert aria-label="Credentials stored in plaintext" variant="destructive">
          <ShieldAlert aria-hidden="true" />
          <AlertTitle>Credentials are stored in plaintext</AlertTitle>
          <AlertDescription>
            This connection&apos;s current credentials are readable from the local config file.
            Metadata-only changes do not rewrite them; replacing the credential pair re-evaluates
            secure storage before saving.
          </AlertDescription>
        </Alert>
      )}
    </>
  );
}
