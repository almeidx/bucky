import { useLayoutEffect, type ReactElement } from "react";
import { createId } from "../../../../shared/modelDefaults.js";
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
  useLayoutEffect(() => {
    if (dialog.focusRemoveOnOpen) {
      document
        .querySelector<HTMLElement>("[data-connection-remove-action]")
        ?.focus({ preventScroll: true });
    }
  }, [dialog.focusRemoveOnOpen]);

  return (
    <ConnectionForm
      announceValidation={dialog.announceValidation}
      connection={dialog.connection}
      draft={dialog.draft}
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
      onRemove={(connection, draft) =>
        props.setDialog({
          confirmationId: createId<"ConnectionRemovalConfirmationId">("remove"),
          kind: "confirm-remove-connection",
          connection,
          returnDialog: { ...dialog, draft, focusRemoveOnOpen: false },
          source: props.connectionRemovalSource,
        })
      }
    />
  );
}
