import { useEffect, useLayoutEffect, useRef, type ReactElement } from "react";
import { Checkbox } from "#components/ui/checkbox";
import { Field, FieldContent, FieldDescription, FieldLabel } from "../ui/field.js";
import { ConnectionFieldError, connectionFieldHasError } from "./ConnectionFieldError.js";
import {
  CONNECTION_HTTP_WARNING_DESCRIPTION_ID,
  CONNECTION_PLAINTEXT_WARNING_DESCRIPTION_ID,
  CONNECTION_TLS_WARNING_DESCRIPTION_ID,
  ConnectionSecurityWarnings,
} from "./ConnectionSecurityWarnings.js";
import type { ConnectionFormApi } from "./useConnectionForm.js";

const SKIP_TLS_DESCRIPTION_ID = "connection-skip-tls-verify-description";

interface ConnectionSecurityCheckFieldsProps {
  acceptPlaintextStorage: boolean;
  acceptedHttpWarning: boolean;
  acceptedTlsWarning: boolean;
  customCaBundlePath: string;
  disabled: boolean;
  focusPlaintextConsent: boolean;
  form: ConnectionFormApi;
  requiresHttpWarning: boolean;
  requiresTlsWarning: boolean;
  requiresPlaintextConsent: boolean;
  skipTlsVerify: boolean;
  usesPlaintextStorage: boolean;
}

export function ConnectionSecurityCheckFields({
  acceptPlaintextStorage,
  acceptedHttpWarning,
  acceptedTlsWarning,
  customCaBundlePath,
  disabled,
  focusPlaintextConsent,
  form,
  requiresHttpWarning,
  requiresTlsWarning,
  requiresPlaintextConsent,
  skipTlsVerify,
  usesPlaintextStorage,
}: ConnectionSecurityCheckFieldsProps): ReactElement {
  const plaintextConsentRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!requiresHttpWarning && acceptedHttpWarning) {
      form.setFieldValue("acceptedHttpWarning", false);
    }
    if (!requiresTlsWarning && acceptedTlsWarning) {
      form.setFieldValue("acceptedTlsWarning", false);
    }
  }, [acceptedHttpWarning, acceptedTlsWarning, form, requiresHttpWarning, requiresTlsWarning]);

  useLayoutEffect(() => {
    const control = plaintextConsentRef.current;
    if (!focusPlaintextConsent || !requiresPlaintextConsent || acceptPlaintextStorage || !control) {
      return;
    }
    control.focus({ preventScroll: true });
    control.scrollIntoView({ block: "nearest" });
  }, [acceptPlaintextStorage, focusPlaintextConsent, requiresPlaintextConsent]);

  const tlsAcceptance = requiresTlsWarning ? (
    <form.Field name="acceptedTlsWarning">
      {(field) => {
        const errorId = "connection-accept-tls-warning-error";
        const invalid = connectionFieldHasError(field.state.meta.errors);
        return (
          <Field
            data-disabled={disabled || undefined}
            data-invalid={invalid || undefined}
            orientation="horizontal"
          >
            <Checkbox
              aria-describedby={describedBy(
                CONNECTION_TLS_WARNING_DESCRIPTION_ID,
                invalid,
                errorId,
              )}
              aria-invalid={invalid || undefined}
              aria-label="I understand and accept the TLS verification risk"
              checked={field.state.value}
              disabled={disabled}
              id="connection-accept-tls-warning"
              name={field.name}
              required
              onCheckedChange={(checked) => field.handleChange(checked)}
            />
            <FieldContent>
              <FieldLabel htmlFor="connection-accept-tls-warning">
                I understand and accept the TLS verification risk
              </FieldLabel>
              <ConnectionFieldError errors={field.state.meta.errors} id={errorId} />
            </FieldContent>
          </Field>
        );
      }}
    </form.Field>
  ) : undefined;

  const httpAcceptance = requiresHttpWarning ? (
    <form.Field name="acceptedHttpWarning">
      {(field) => {
        const errorId = "connection-accept-http-warning-error";
        const invalid = connectionFieldHasError(field.state.meta.errors);
        return (
          <Field
            data-disabled={disabled || undefined}
            data-invalid={invalid || undefined}
            orientation="horizontal"
          >
            <Checkbox
              aria-describedby={describedBy(
                CONNECTION_HTTP_WARNING_DESCRIPTION_ID,
                invalid,
                errorId,
              )}
              aria-invalid={invalid || undefined}
              aria-label="I understand and accept sending credentials over HTTP"
              checked={field.state.value}
              disabled={disabled}
              id="connection-accept-http-warning"
              name={field.name}
              required
              onCheckedChange={(checked) => field.handleChange(checked)}
            />
            <FieldContent>
              <FieldLabel htmlFor="connection-accept-http-warning">
                I understand and accept sending credentials over HTTP
              </FieldLabel>
              <ConnectionFieldError errors={field.state.meta.errors} id={errorId} />
            </FieldContent>
          </Field>
        );
      }}
    </form.Field>
  ) : undefined;

  const plaintextAcceptance = requiresPlaintextConsent ? (
    <form.Field name="acceptPlaintextStorage">
      {(field) => {
        const errorId = "connection-accept-plaintext-storage-error";
        const invalid = connectionFieldHasError(field.state.meta.errors);
        return (
          <Field
            data-disabled={disabled || undefined}
            data-invalid={invalid || undefined}
            orientation="horizontal"
          >
            <Checkbox
              ref={plaintextConsentRef}
              aria-describedby={describedBy(
                CONNECTION_PLAINTEXT_WARNING_DESCRIPTION_ID,
                invalid,
                errorId,
              )}
              aria-invalid={invalid || undefined}
              aria-label="I understand and accept plaintext credential storage"
              checked={field.state.value}
              disabled={disabled}
              id="connection-accept-plaintext-storage"
              name={field.name}
              required
              onCheckedChange={(checked) => field.handleChange(checked)}
            />
            <FieldContent>
              <FieldLabel htmlFor="connection-accept-plaintext-storage">
                I understand and accept plaintext credential storage
              </FieldLabel>
              <ConnectionFieldError errors={field.state.meta.errors} id={errorId} />
            </FieldContent>
          </Field>
        );
      }}
    </form.Field>
  ) : undefined;

  return (
    <>
      <form.Field name="skipTlsVerify">
        {(field) => (
          <Field data-disabled={disabled || undefined} orientation="horizontal">
            <Checkbox
              aria-describedby={SKIP_TLS_DESCRIPTION_ID}
              aria-label="Skip TLS verification"
              checked={field.state.value}
              disabled={disabled}
              id="connection-skip-tls-verify"
              name={field.name}
              onCheckedChange={(checked) => field.handleChange(checked)}
            />
            <FieldContent>
              <FieldLabel htmlFor="connection-skip-tls-verify">Skip TLS verification</FieldLabel>
              <FieldDescription id={SKIP_TLS_DESCRIPTION_ID}>
                Disables server certificate checks. Use only for short-lived troubleshooting when a
                trusted CA bundle cannot be provided.
              </FieldDescription>
            </FieldContent>
          </Field>
        )}
      </form.Field>
      <ConnectionSecurityWarnings
        acceptPlaintextStorage={acceptPlaintextStorage}
        acceptedHttpWarning={acceptedHttpWarning}
        acceptedTlsWarning={acceptedTlsWarning}
        customCaBundlePath={customCaBundlePath}
        httpAcceptance={httpAcceptance}
        plaintextAcceptance={plaintextAcceptance}
        reactivePlaintextConsent={focusPlaintextConsent}
        requiresHttpWarning={requiresHttpWarning}
        requiresPlaintextConsent={requiresPlaintextConsent}
        requiresTlsWarning={requiresTlsWarning}
        skipTlsVerify={skipTlsVerify}
        tlsAcceptance={tlsAcceptance}
        usesPlaintextStorage={usesPlaintextStorage}
      />
    </>
  );
}

function describedBy(descriptionId: string, invalid: boolean, errorId: string): string {
  return invalid ? `${descriptionId} ${errorId}` : descriptionId;
}
