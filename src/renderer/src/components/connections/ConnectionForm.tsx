import { useRef, type ReactElement } from "react";
import type { ConnectionMetadata } from "../../../../shared/types.js";
import { DIALOG_FORM_LAYOUT_CLASS_NAME } from "../dialogs/DialogScrollableBody.js";
import { ConnectionFormContent } from "./ConnectionFormContent.js";
import { validateConnectionFormSubmit } from "./connectionFormSubmitValidation.js";
import { useConnectionForm } from "./useConnectionForm.js";
import type { ConnectionFormProps, ConnectionFormValues } from "./connectionFormTypes.js";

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
  const formElementRef = useRef<HTMLFormElement>(null);
  const {
    form,
    applyProviderTemplate,
    markAddressingEdited,
    markEndpointEdited,
    markRegionEdited,
  } = useConnectionForm({
    connection,
    onSubmit,
    onSubmitInvalid: (values) => {
      const formElement = formElementRef.current;
      if (formElement) {
        focusFirstInvalidConnectionControl(formElement, values, connection);
      }
    },
  });

  return (
    <form.Subscribe selector={(state) => state.isSubmitting}>
      {(isSubmitting) => (
        <form
          aria-busy={isSubmitting || testing}
          className={DIALOG_FORM_LAYOUT_CLASS_NAME}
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
      )}
    </form.Subscribe>
  );
}

function focusFirstInvalidConnectionControl(
  formElement: HTMLFormElement,
  values: ConnectionFormValues,
  connection?: ConnectionMetadata,
): void {
  const submitErrors = validateConnectionFormSubmit(values, connection);
  if (!submitErrors) {
    return;
  }

  const invalidFieldNames = new Set(Object.keys(submitErrors.fields));
  const invalidControl = Array.from(formElement.elements).find(
    (control): control is HTMLElement =>
      control instanceof HTMLElement && invalidFieldNames.has(control.getAttribute("name") ?? ""),
  );
  if (!invalidControl) {
    return;
  }

  invalidControl.focus({ preventScroll: true });
  const focusedControl =
    document.activeElement instanceof HTMLElement && formElement.contains(document.activeElement)
      ? document.activeElement
      : invalidControl;
  focusedControl.scrollIntoView({ block: "nearest" });
}
