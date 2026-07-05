import type { ReactElement } from "react";
import { ConnectionFormContent } from "./ConnectionFormContent.js";
import { useConnectionForm } from "./useConnectionForm.js";
import type { ConnectionFormProps } from "./connectionFormTypes.js";

export function ConnectionForm({
  connection,
  importAvailable,
  importCandidates,
  importError,
  importHttpWarningCandidate,
  importLoading,
  importUnavailableMessage,
  importingCandidateId,
  testing,
  validation,
  onAcceptImportHttpWarning,
  onImportCandidate,
  onLoadImports,
  onSubmit,
  onTest,
  onRemove,
}: ConnectionFormProps): ReactElement {
  const {
    form,
    applyProviderTemplate,
    markAddressingEdited,
    markEndpointEdited,
    markRegionEdited,
  } = useConnectionForm({ connection, onSubmit });

  return (
    <form
      className="connection-form"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <ConnectionFormContent
        connection={connection}
        form={form}
        importAvailable={importAvailable}
        importCandidates={importCandidates}
        importError={importError}
        importHttpWarningCandidate={importHttpWarningCandidate}
        importLoading={importLoading}
        importUnavailableMessage={importUnavailableMessage}
        importingCandidateId={importingCandidateId}
        testing={testing}
        validation={validation}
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
    </form>
  );
}
