import type { ReactElement } from "react";
import { ConnectionFormSections } from "./ConnectionFormSections.js";
import type { ProviderTemplateFieldUpdates } from "./connectionFormInitialState.js";
import type { ConnectionFormProps, ConnectionFormValues } from "./connectionFormTypes.js";
import {
  connectionFormHasUnsavedChanges,
  connectionFormViewState,
} from "./connectionFormViewState.js";
import type { ConnectionFormApi } from "./useConnectionForm.js";

interface ConnectionFormContentProps extends Omit<ConnectionFormProps, "onSubmit"> {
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
  importCandidates,
  importError,
  importHttpWarningCandidate,
  importPlaintextCandidate,
  importLoading,
  importUnavailableMessage,
  importingCandidateId,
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
  onAcceptImportHttpWarning,
  onAcceptImportPlaintextWarning,
  onImportCandidate,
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
          importCandidates={importCandidates}
          importError={importError}
          importHttpWarningCandidate={importHttpWarningCandidate}
          importPlaintextCandidate={importPlaintextCandidate}
          importLoading={importLoading}
          importUnavailableMessage={importUnavailableMessage}
          importingCandidateId={importingCandidateId}
          hasUnsavedChanges={
            connection ? connectionFormHasUnsavedChanges(values, connection) : false
          }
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
          onAcceptImportHttpWarning={onAcceptImportHttpWarning}
          onAcceptImportPlaintextWarning={onAcceptImportPlaintextWarning}
          onImportCandidate={onImportCandidate}
          onLoadImports={onLoadImports}
          onRemove={onRemove}
          onTest={onTest}
        />
      )}
    </form.Subscribe>
  );
}
