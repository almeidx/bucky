import { ShieldAlert } from "lucide-react";
import { ReactElement } from "react";
import { type ConnectionMetadata } from "../../../../shared/types.js";
import { Alert, AlertDescription } from "../ui/alert.js";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSeparator,
  FieldSet,
} from "../ui/field.js";
import { Input } from "../ui/input.js";
import { NativeSelect, NativeSelectOption } from "../ui/native-select.js";
import { ConnectionBucketsSection } from "./ConnectionBucketsSection.js";
import { ConnectionCredentialPairFields } from "./ConnectionCredentialPairFields.js";
import { ConnectionEndpointUrlField } from "./ConnectionEndpointUrlField.js";
import { ConnectionFieldError, connectionFieldHasError } from "./ConnectionFieldError.js";
import { ConnectionProviderField } from "./ConnectionProviderField.js";
import { ConnectionRegionField } from "./ConnectionRegionField.js";
import { ConnectionSecuritySection } from "./ConnectionSecuritySection.js";
import { ConnectionSessionCredentialFields } from "./ConnectionSessionCredentialFields.js";
import { type ProviderTemplateFieldUpdates } from "./connectionFormInitialState.js";
import { type ConnectionFormValues } from "./connectionFormTypes.js";
import { type ConnectionFormViewState } from "./connectionFormViewState.js";
import { type ConnectionFormApi } from "./useConnectionForm.js";

interface ConnectionFormFieldGroupsProps {
  connection?: ConnectionMetadata;
  disabled: boolean;
  form: ConnectionFormApi;
  focusPlaintextConsent: boolean;
  values: ConnectionFormValues;
  viewState: ConnectionFormViewState;
  applyProviderTemplate(provider: ConnectionFormValues["provider"]): ProviderTemplateFieldUpdates;
  markAddressingEdited(): void;
  markEndpointEdited(): void;
  markRegionEdited(): void;
}

export function ConnectionFormFieldGroups({
  connection,
  disabled,
  form,
  focusPlaintextConsent,
  values,
  viewState,
  applyProviderTemplate,
  markAddressingEdited,
  markEndpointEdited,
  markRegionEdited,
}: ConnectionFormFieldGroupsProps): ReactElement {
  return (
    <FieldSet disabled={disabled}>
      <FieldLegend className="sr-only">Connection settings</FieldLegend>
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
          customCaBundlePath={values.customCaBundlePath}
          disabled={disabled}
          focusPlaintextConsent={focusPlaintextConsent && !values.acceptPlaintextStorage}
          form={form}
          requiresHttpWarning={viewState.requiresHttpWarning}
          requiresTlsWarning={viewState.requiresTlsWarning}
          requiresPlaintextConsent={viewState.requiresPlaintextConsent}
          skipTlsVerify={values.skipTlsVerify}
          usesPlaintextStorage={connection?.secretStorage === "plaintext"}
        />
        <FieldSeparator />
        <ConnectionBucketsSection form={form} />
      </FieldGroup>
    </FieldSet>
  );
}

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
    <FieldSet aria-describedby="connection-credentials-description">
      <FieldLegend>Credentials</FieldLegend>
      <FieldDescription id="connection-credentials-description">
        {requiresCredentialPair
          ? "Session credentials are optional."
          : "Leave both credential fields blank to keep stored credentials; enter both to replace them."}
      </FieldDescription>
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

interface ConnectionEndpointSectionProps {
  form: ConnectionFormApi;
  applyProviderTemplate(provider: ConnectionFormValues["provider"]): ProviderTemplateFieldUpdates;
  markAddressingEdited(): void;
  markEndpointEdited(): void;
  markRegionEdited(): void;
}

export function ConnectionEndpointSection({
  form,
  applyProviderTemplate,
  markAddressingEdited,
  markEndpointEdited,
  markRegionEdited,
}: ConnectionEndpointSectionProps): ReactElement {
  return (
    <FieldSet>
      <FieldLegend>Endpoint</FieldLegend>
      <FieldGroup className="grid grid-cols-1 gap-4 @xl/field-group:grid-cols-2">
        <ConnectionEndpointIdentityFields
          form={form}
          applyProviderTemplate={applyProviderTemplate}
        />
        <ConnectionEndpointAddressFields
          form={form}
          markAddressingEdited={markAddressingEdited}
          markEndpointEdited={markEndpointEdited}
          markRegionEdited={markRegionEdited}
        />
      </FieldGroup>
    </FieldSet>
  );
}

interface ConnectionEndpointAddressFieldsProps {
  form: ConnectionFormApi;
  markAddressingEdited(): void;
  markEndpointEdited(): void;
  markRegionEdited(): void;
}

export function ConnectionEndpointAddressFields({
  form,
  markAddressingEdited,
  markEndpointEdited,
  markRegionEdited,
}: ConnectionEndpointAddressFieldsProps): ReactElement {
  return (
    <>
      <ConnectionEndpointUrlField form={form} markEndpointEdited={markEndpointEdited} />
      <ConnectionRegionField form={form} markRegionEdited={markRegionEdited} />
      <ConnectionAddressingField form={form} markAddressingEdited={markAddressingEdited} />
    </>
  );
}

interface ConnectionAddressingFieldProps {
  form: ConnectionFormApi;
  markAddressingEdited(): void;
}

export function ConnectionAddressingField({
  form,
  markAddressingEdited,
}: ConnectionAddressingFieldProps): ReactElement {
  return (
    <form.Field name="addressing">
      {(field) => (
        <Field>
          <FieldLabel htmlFor="connection-addressing-style">Addressing style</FieldLabel>
          <NativeSelect
            aria-describedby="connection-addressing-style-description"
            className="w-full"
            id="connection-addressing-style"
            name={field.name}
            value={field.state.value}
            onChange={(event) => {
              markAddressingEdited();
              field.handleChange(event.currentTarget.value as ConnectionFormValues["addressing"]);
            }}
          >
            <NativeSelectOption value="path">Path-style</NativeSelectOption>
            <NativeSelectOption value="virtual">Virtual-hosted</NativeSelectOption>
          </NativeSelect>
          <FieldDescription id="connection-addressing-style-description">
            Use path-style if virtual-hosted buckets are unsupported.
          </FieldDescription>
        </Field>
      )}
    </form.Field>
  );
}

interface ConnectionEndpointIdentityFieldsProps {
  form: ConnectionFormApi;
  applyProviderTemplate(provider: ConnectionFormValues["provider"]): ProviderTemplateFieldUpdates;
}

export function ConnectionEndpointIdentityFields({
  form,
  applyProviderTemplate,
}: ConnectionEndpointIdentityFieldsProps): ReactElement {
  return (
    <>
      <ConnectionDisplayNameField form={form} />
      <ConnectionProviderField form={form} applyProviderTemplate={applyProviderTemplate} />
    </>
  );
}

interface ConnectionDisplayNameFieldProps {
  form: ConnectionFormApi;
}

export function ConnectionDisplayNameField({
  form,
}: ConnectionDisplayNameFieldProps): ReactElement {
  return (
    <form.Field name="displayName">
      {(field) => {
        const errorId = "connection-display-name-error";
        const invalid = connectionFieldHasError(field.state.meta.errors);
        return (
          <Field data-invalid={invalid || undefined}>
            <FieldLabel
              className="after:ml-0.5 after:text-destructive after:content-['*']"
              htmlFor="connection-display-name"
            >
              Display name
            </FieldLabel>
            <Input
              aria-describedby={invalid ? errorId : undefined}
              aria-invalid={invalid || undefined}
              id="connection-display-name"
              name={field.name}
              placeholder="Production backups"
              required
              value={field.state.value}
              onChange={(event) => field.handleChange(event.currentTarget.value)}
            />
            <ConnectionFieldError errors={field.state.meta.errors} id={errorId} />
          </Field>
        );
      }}
    </form.Field>
  );
}
