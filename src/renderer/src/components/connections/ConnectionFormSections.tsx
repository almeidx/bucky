import type { ReactElement } from "react";
import { DialogScrollableBody } from "../dialogs/DialogScrollableBody.js";
import { ConnectionFormActions } from "./ConnectionFormActions.js";
import { ConnectionFormFieldGroups } from "./ConnectionFormFieldGroups.js";
import { ConnectionFormHeader } from "./ConnectionFormHeader.js";
import { ConnectionFormImportSlot } from "./ConnectionFormImportSlot.js";
import { ConnectionValidationResult } from "./ConnectionValidationResult.js";
import type { ConnectionFormProps, ConnectionFormValues } from "./connectionFormTypes.js";
import type { ConnectionFormViewState } from "./connectionFormViewState.js";
import type { ConnectionFormApi } from "./useConnectionForm.js";

interface ConnectionFormSectionsProps extends Omit<ConnectionFormProps, "onSubmit"> {
  canSubmit: boolean;
  form: ConnectionFormApi;
  isSubmitting: boolean;
  values: ConnectionFormValues;
  viewState: ConnectionFormViewState;
  applyProviderTemplate(provider: ConnectionFormValues["provider"]): void;
  markAddressingEdited(): void;
  markEndpointEdited(): void;
  markRegionEdited(): void;
}

export function ConnectionFormSections({
  canSubmit,
  connection,
  form,
  importAvailable,
  importCandidates,
  importError,
  importHttpWarningCandidate,
  importLoading,
  importUnavailableMessage,
  importingCandidateId,
  isSubmitting,
  testing,
  validation,
  values,
  viewState,
  applyProviderTemplate,
  markAddressingEdited,
  markEndpointEdited,
  markRegionEdited,
  onAcceptImportHttpWarning,
  onImportCandidate,
  onLoadImports,
  onRemove,
  onTest,
}: ConnectionFormSectionsProps): ReactElement {
  return (
    <>
      <ConnectionFormHeader connection={connection} provider={values.provider} />
      <DialogScrollableBody>
        <ConnectionFormImportSlot
          connection={connection}
          importAvailable={importAvailable}
          importCandidates={importCandidates}
          importError={importError}
          importHttpWarningCandidate={importHttpWarningCandidate}
          importLoading={importLoading}
          importUnavailableMessage={importUnavailableMessage}
          importingCandidateId={importingCandidateId}
          onAcceptImportHttpWarning={onAcceptImportHttpWarning}
          onImportCandidate={onImportCandidate}
          onLoadImports={onLoadImports}
        />
        <ConnectionFormFieldGroups
          form={form}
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
