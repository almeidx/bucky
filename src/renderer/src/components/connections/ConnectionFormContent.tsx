import type { ReactElement } from "react";
import { ConnectionFormSections } from "./ConnectionFormSections.js";
import type { ProviderTemplateFieldUpdates } from "./connectionFormInitialState.js";
import type { ConnectionFormProps, ConnectionFormValues } from "./connectionFormTypes.js";
import { connectionFormViewState } from "./connectionFormViewState.js";
import type { ConnectionFormApi } from "./useConnectionForm.js";

type DedicatedImportProp =
  | "importAwsReadable"
  | "importCandidates"
  | "importError"
  | "importHttpWarningCandidate"
  | "importLoading"
  | "importMode"
  | "importPlaintextCandidate"
  | "importRcloneReadable"
  | "importReturnToManual"
  | "importingCandidateId"
  | "onAcceptImportHttpWarning"
  | "onAcceptImportPlaintextWarning"
  | "onExitImportMode"
  | "onImportCandidate"
  | "onResetImportFeedback";

interface ConnectionFormContentProps extends Omit<
  ConnectionFormProps,
  "onSubmit" | DedicatedImportProp
> {
  form: ConnectionFormApi;
  keyringAvailable: boolean | undefined;
  plaintextConsentRequired: boolean | undefined;
  submissionPending: boolean;
  applyProviderTemplate(provider: ConnectionFormValues["provider"]): ProviderTemplateFieldUpdates;
  markAddressingEdited(): void;
  markEndpointEdited(): void;
  markRegionEdited(): void;
}

export function ConnectionFormContent({
  announceValidation,
  connection,
  error,
  form,
  importAvailable,
  importUnavailableMessage,
  keyringAvailable,
  plaintextConsentRequired,
  submissionPending,
  testing,
  validation,
  validationRefreshError,
  applyProviderTemplate,
  markAddressingEdited,
  markEndpointEdited,
  markRegionEdited,
  onLoadImports,
  onRemove,
  onTest,
}: ConnectionFormContentProps): ReactElement {
  return (
    <form.Subscribe
      selector={(state) => [state.values, state.canSubmit, state.isSubmitting] as const}
    >
      {([values, canSubmit, isSubmitting]) => (
        <ConnectionFormSections
          announceValidation={announceValidation}
          canSubmit={canSubmit}
          connection={connection}
          error={error}
          form={form}
          importAvailable={importAvailable}
          importUnavailableMessage={importUnavailableMessage}
          isSubmitting={isSubmitting}
          focusPlaintextConsent={plaintextConsentRequired === true}
          submissionPending={submissionPending}
          testing={testing}
          validation={validation}
          validationRefreshError={validationRefreshError}
          values={values}
          viewState={connectionFormViewState(values, connection, {
            keyringAvailable,
            forcePlaintextConsent: plaintextConsentRequired,
          })}
          applyProviderTemplate={applyProviderTemplate}
          markAddressingEdited={markAddressingEdited}
          markEndpointEdited={markEndpointEdited}
          markRegionEdited={markRegionEdited}
          onLoadImports={onLoadImports}
          onRemove={onRemove}
          onTest={onTest}
        />
      )}
    </form.Subscribe>
  );
}
