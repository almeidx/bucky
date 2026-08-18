import type { ReactElement } from "react";
import { ConnectionForm } from "../connections/ConnectionForm.js";
import type { ConnectionDialogContentProps as ConnectionDialogActions } from "./DialogRenderer.types.js";
import type { ActiveDialogState } from "./DialogRenderer.types.js";

interface ConnectionDialogContentProps {
  dialog: Extract<ActiveDialogState, { kind: "connection" }>;
  props: ConnectionDialogActions;
}

export function ConnectionDialogContent({
  dialog,
  props,
}: ConnectionDialogContentProps): ReactElement {
  return (
    <ConnectionForm
      announceValidation={dialog.announceValidation}
      connection={dialog.connection}
      error={dialog.error}
      importAvailable={props.importAvailable}
      importCandidates={dialog.importCandidates}
      importError={dialog.importError}
      importHttpWarningCandidate={dialog.importHttpWarningCandidate}
      importPlaintextCandidate={dialog.importPlaintextCandidate}
      importLoading={dialog.importLoading ?? false}
      importUnavailableMessage={props.importUnavailableMessage}
      importingCandidateId={dialog.importingCandidateId}
      plaintextConsentRequired={dialog.plaintextConsentRequired}
      testing={dialog.testing ?? false}
      validation={dialog.validation}
      validationRefreshError={dialog.validationRefreshError}
      onAcceptImportHttpWarning={(candidate) => props.importCandidate(candidate, true)}
      onAcceptImportPlaintextWarning={(candidate) => props.importCandidate(candidate, true, true)}
      onImportCandidate={(candidate) => props.importCandidate(candidate)}
      onLoadImports={props.loadImportCandidates}
      onSubmit={props.saveConnection}
      onTest={() => props.testConnection(dialog.connection)}
      onRemove={(connection) =>
        props.setDialog({
          kind: "confirm-remove-connection",
          connection,
          source: props.connectionRemovalSource,
        })
      }
    />
  );
}
