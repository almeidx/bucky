import type { ReactElement } from "react";
import { ConnectionFormSections } from "./ConnectionFormSections.js";
import type { ConnectionFormProps, ConnectionFormValues } from "./connectionFormTypes.js";
import { connectionFormViewState } from "./connectionFormViewState.js";
import type { ConnectionFormApi } from "./useConnectionForm.js";

interface ConnectionFormContentProps extends Omit<ConnectionFormProps, "onSubmit"> {
  form: ConnectionFormApi;
  applyProviderTemplate(provider: ConnectionFormValues["provider"]): void;
  markAddressingEdited(): void;
  markEndpointEdited(): void;
  markRegionEdited(): void;
}

export function ConnectionFormContent({
  connection,
  form,
  importAvailable,
  importCandidates,
  importError,
  importHttpWarningCandidate,
  importLoading,
  importUnavailableMessage,
  importingCandidateId,
  testing,
  validation,
  applyProviderTemplate,
  markAddressingEdited,
  markEndpointEdited,
  markRegionEdited,
  onAcceptImportHttpWarning,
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
          canSubmit={canSubmit}
          connection={connection}
          form={form}
          importAvailable={importAvailable}
          importCandidates={importCandidates}
          importError={importError}
          importHttpWarningCandidate={importHttpWarningCandidate}
          importLoading={importLoading}
          importUnavailableMessage={importUnavailableMessage}
          importingCandidateId={importingCandidateId}
          isSubmitting={isSubmitting}
          testing={testing}
          validation={validation}
          values={values}
          viewState={connectionFormViewState(values, connection)}
          applyProviderTemplate={applyProviderTemplate}
          markAddressingEdited={markAddressingEdited}
          markEndpointEdited={markEndpointEdited}
          markRegionEdited={markRegionEdited}
          onAcceptImportHttpWarning={onAcceptImportHttpWarning}
          onImportCandidate={onImportCandidate}
          onLoadImports={onLoadImports}
          onRemove={onRemove}
          onTest={onTest}
        />
      )}
    </form.Subscribe>
  );
}
