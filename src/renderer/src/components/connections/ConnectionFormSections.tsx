import type { ReactElement } from "react";
import { DialogScrollableBody } from "../dialogs/DialogScrollableBody.js";
import { DialogFormHeaderGroup } from "../dialogs/DialogFormHeaderGroup.js";
import { ConnectionFormActions } from "./ConnectionFormActions.js";
import { ConnectionFormFieldGroups } from "./ConnectionFormFieldGroups.js";
import { ConnectionFormHeader } from "./ConnectionFormHeader.js";
import { ConnectionFormImportSlot } from "./ConnectionFormImportSlot.js";
import { ConnectionValidationResult } from "./ConnectionValidationResult.js";
import type { ProviderTemplateFieldUpdates } from "./connectionFormInitialState.js";
import type { ConnectionFormProps, ConnectionFormValues } from "./connectionFormTypes.js";
import type { ConnectionFormViewState } from "./connectionFormViewState.js";
import type { ConnectionFormApi } from "./useConnectionForm.js";

interface ConnectionFormSectionsProps extends Omit<ConnectionFormProps, "onSubmit"> {
  canSubmit: boolean;
  form: ConnectionFormApi;
  isSubmitting: boolean;
  focusPlaintextConsent: boolean;
  submissionPending: boolean;
  values: ConnectionFormValues;
  viewState: ConnectionFormViewState;
  applyProviderTemplate(provider: ConnectionFormValues["provider"]): ProviderTemplateFieldUpdates;
  markAddressingEdited(): void;
  markEndpointEdited(): void;
  markRegionEdited(): void;
}

export function ConnectionFormSections({
  canSubmit,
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
  isSubmitting,
  focusPlaintextConsent,
  submissionPending,
  testing,
  validation,
  values,
  viewState,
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
}: ConnectionFormSectionsProps): ReactElement {
  return (
    <>
      <DialogFormHeaderGroup error={error}>
        <ConnectionFormHeader connection={connection} provider={values.provider} />
      </DialogFormHeaderGroup>
      <DialogScrollableBody viewportClassName="scroll-fade overscroll-contain">
        <ConnectionFormImportSlot
          connection={connection}
          importAvailable={importAvailable}
          importCandidates={importCandidates}
          importError={importError}
          importHttpWarningCandidate={importHttpWarningCandidate}
          importPlaintextCandidate={importPlaintextCandidate}
          importLoading={importLoading}
          importUnavailableMessage={importUnavailableMessage}
          importingCandidateId={importingCandidateId}
          onAcceptImportHttpWarning={onAcceptImportHttpWarning}
          onAcceptImportPlaintextWarning={onAcceptImportPlaintextWarning}
          onImportCandidate={onImportCandidate}
          onLoadImports={onLoadImports}
        />
        <ConnectionFormFieldGroups
          connection={connection}
          disabled={submissionPending || testing}
          form={form}
          isCreatingConnection={!connection}
          focusPlaintextConsent={focusPlaintextConsent}
          values={values}
          viewState={viewState}
          applyProviderTemplate={applyProviderTemplate}
          markAddressingEdited={markAddressingEdited}
          markEndpointEdited={markEndpointEdited}
          markRegionEdited={markRegionEdited}
        />
        <ConnectionValidationResult connection={connection} validation={validation} />
      </DialogScrollableBody>
      <ConnectionFormActions
        canSubmit={canSubmit}
        connection={connection}
        isSubmitting={isSubmitting}
        testing={testing}
        onRemove={onRemove}
        onTest={onTest}
      />
    </>
  );
}
