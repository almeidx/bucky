import { useLayoutEffect, useRef, useState, type ReactElement } from "react";
import { cn } from "#lib/utils";
import type { ConnectionMetadata } from "../../../../shared/types.js";
import { useRendererKeyringAvailable } from "../../state/rendererSnapshotCapabilitySelectors.js";
import { DIALOG_FORM_LAYOUT_CLASS_NAME } from "../dialogs/DialogScrollableBody.js";
import { ConnectionFormContent } from "./ConnectionFormContent.js";
import { ConnectionImportDialog } from "./ConnectionImportDialog.js";
import { validateConnectionFormSubmit } from "./connectionFormSubmitValidation.js";
import { useConnectionForm } from "./useConnectionForm.js";
import type { ConnectionFormProps, ConnectionFormValues } from "./connectionFormTypes.js";
import type { ConnectionFormSecurityOptions } from "./connectionFormViewState.js";

export function ConnectionForm({
  announceValidation,
  connection,
  error,
  importAvailable,
  importAwsReadable,
  importCandidates,
  importError,
  importHttpWarningCandidate,
  importPlaintextCandidate,
  importMode,
  importRcloneReadable,
  importReturnToManual,
  importLoading,
  importUnavailableMessage,
  importingCandidateId,
  plaintextConsentRequired,
  testing,
  validation,
  validationRefreshError,
  onAcceptImportHttpWarning,
  onAcceptImportPlaintextWarning,
  onImportCandidate,
  onExitImportMode,
  onLoadImports,
  onResetImportFeedback,
  onSubmit,
  onTest,
  onRemove,
}: ConnectionFormProps): ReactElement {
  const formElementRef = useRef<HTMLFormElement>(null);
  const previousImportModeRef = useRef(importMode);
  const [submissionPending, setSubmissionPending] = useState(false);
  const keyringAvailable = useRendererKeyringAvailable();
  const securityOptions = { keyringAvailable, forcePlaintextConsent: plaintextConsentRequired };
  const {
    form,
    applyProviderTemplate,
    markAddressingEdited,
    markEndpointEdited,
    markRegionEdited,
  } = useConnectionForm({
    connection,
    onSubmit: async (values) => {
      setSubmissionPending(true);
      try {
        await onSubmit(values);
      } finally {
        setSubmissionPending(false);
      }
    },
    onSubmitInvalid: (values) => {
      const formElement = formElementRef.current;
      if (formElement) {
        focusFirstInvalidConnectionControl(formElement, values, connection, securityOptions);
      }
    },
    securityOptions,
  });

  useLayoutEffect(() => {
    if (previousImportModeRef.current === importMode) {
      return;
    }
    previousImportModeRef.current = importMode;
    const target = document.querySelector<HTMLElement>(
      importMode ? "#connection-import-dialog" : "#connection-import-launcher",
    );
    target?.focus({ preventScroll: true });
  }, [importMode]);

  if (importMode) {
    return (
      <ConnectionImportDialog
        importAvailable={importAvailable}
        importAwsReadable={importAwsReadable}
        importCandidates={importCandidates}
        importError={importError}
        importHttpWarningCandidate={importHttpWarningCandidate}
        importLoading={importLoading}
        importPlaintextCandidate={importPlaintextCandidate}
        importRcloneReadable={importRcloneReadable}
        importReturnToManual={importReturnToManual}
        importUnavailableMessage={importUnavailableMessage}
        importingCandidateId={importingCandidateId}
        onAcceptImportHttpWarning={onAcceptImportHttpWarning}
        onAcceptImportPlaintextWarning={onAcceptImportPlaintextWarning}
        onExitImportMode={onExitImportMode}
        onImportCandidate={onImportCandidate}
        onLoadImports={onLoadImports}
        onResetImportFeedback={onResetImportFeedback}
      />
    );
  }

  return (
    <form.Subscribe selector={(state) => state.isSubmitting}>
      {(isSubmitting) => (
        <form
          aria-busy={isSubmitting || testing}
          className={cn(DIALOG_FORM_LAYOUT_CLASS_NAME, connection && "overflow-clip")}
          noValidate
          ref={formElementRef}
          onSubmit={(event) => {
            event.preventDefault();
            if (form.state.isSubmitting) {
              return;
            }
            void form.handleSubmit();
          }}
        >
          <ConnectionFormContent
            announceValidation={announceValidation}
            connection={connection}
            error={error}
            form={form}
            importAvailable={importAvailable}
            importUnavailableMessage={importUnavailableMessage}
            testing={testing}
            validation={validation}
            validationRefreshError={validationRefreshError}
            keyringAvailable={keyringAvailable}
            plaintextConsentRequired={plaintextConsentRequired}
            submissionPending={submissionPending}
            applyProviderTemplate={applyProviderTemplate}
            markAddressingEdited={markAddressingEdited}
            markEndpointEdited={markEndpointEdited}
            markRegionEdited={markRegionEdited}
            onLoadImports={onLoadImports}
            onRemove={onRemove}
            onTest={onTest}
          />
        </form>
      )}
    </form.Subscribe>
  );
}

function focusFirstInvalidConnectionControl(
  formElement: HTMLFormElement,
  values: ConnectionFormValues,
  connection?: ConnectionMetadata,
  securityOptions?: ConnectionFormSecurityOptions,
): void {
  const submitErrors = validateConnectionFormSubmit(values, connection, securityOptions);
  if (!submitErrors) {
    return;
  }

  const invalidFieldNames = new Set(Object.keys(submitErrors.fields));
  const invalidFormControl = Array.from(formElement.elements).find(
    (control): control is HTMLElement =>
      control instanceof HTMLElement && invalidFieldNames.has(control.getAttribute("name") ?? ""),
  );
  if (!invalidFormControl) {
    return;
  }
  const invalidControl =
    invalidFormControl
      .closest('[data-slot="field"]')
      ?.querySelector<HTMLElement>(
        '[data-slot="checkbox"], input:not([type="hidden"]), select, textarea',
      ) ?? invalidFormControl;

  invalidControl.focus({ preventScroll: true });
  const focusedControl =
    document.activeElement instanceof HTMLElement && formElement.contains(document.activeElement)
      ? document.activeElement
      : invalidControl;
  scrollConnectionControlIntoView(focusedControl);
}

function scrollConnectionControlIntoView(control: HTMLElement): void {
  const viewport = control.closest<HTMLElement>("[data-slot='scroll-area-viewport']");
  if (!viewport) {
    return;
  }

  const target = control.closest<HTMLElement>("[data-slot='field']") ?? control;
  const viewportRect = viewport.getBoundingClientRect();
  const targetRect = target.getBoundingClientRect();
  const scrollPadding = 8;
  const visibleTop = viewportRect.top + scrollPadding;
  const visibleBottom = viewportRect.bottom - scrollPadding;

  if (targetRect.top < visibleTop) {
    viewport.scrollTop += targetRect.top - visibleTop;
  } else if (targetRect.bottom > visibleBottom) {
    viewport.scrollTop += targetRect.bottom - visibleBottom;
  }
}
