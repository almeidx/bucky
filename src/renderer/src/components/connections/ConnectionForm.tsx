import { useStore } from "@tanstack/react-form";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactElement } from "react";
import { cn } from "#lib/utils";
import { useRendererKeyringAvailable } from "../../state/rendererSnapshotCapabilitySelectors.js";
import { DIALOG_FORM_LAYOUT_CLASS_NAME } from "../dialogs/DialogScrollableBody.js";
import { ConnectionFormContent } from "./ConnectionFormContent.js";
import { focusConnectionControl, scrollConnectionControlIntoView } from "./connectionFormFocus.js";
import {
  validateConnectionFormSubmit,
  type ConnectionFormSubmitErrors,
} from "./connectionFormSubmitValidation.js";
import { useConnectionForm } from "./useConnectionForm.js";
import type { ConnectionFormProps } from "./connectionFormTypes.js";

export function ConnectionForm({
  announceValidation,
  connection,
  error,
  importAvailable,
  importCandidates,
  importError,
  importHttpWarningCandidate,
  importPlaintextCandidate,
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
  onLoadImports,
  onSubmit,
  onTest,
  onRemove,
}: ConnectionFormProps): ReactElement {
  const formElementRef = useRef<HTMLFormElement>(null);
  const submitLockedRef = useRef(false);
  const [showSubmitValidation, setShowSubmitValidation] = useState(false);
  const keyringAvailable = useRendererKeyringAvailable();
  const securityOptions = useMemo(
    () => ({ keyringAvailable, forcePlaintextConsent: plaintextConsentRequired }),
    [keyringAvailable, plaintextConsentRequired],
  );
  const {
    form,
    applyProviderTemplate,
    markAddressingEdited,
    markEndpointEdited,
    markRegionEdited,
  } = useConnectionForm({
    connection,
    onSubmit: async (values) => {
      setShowSubmitValidation(false);
      await onSubmit(values);
    },
    onSubmitInvalid: () => {
      setShowSubmitValidation(true);
    },
    securityOptions,
  });
  const isSubmitting = useStore(form.store, (state) => state.isSubmitting);

  useLayoutEffect(() => {
    if (!showSubmitValidation || isSubmitting) {
      return;
    }
    const formElement = formElementRef.current;
    const submitErrors = validateConnectionFormSubmit(
      form.state.values,
      connection,
      securityOptions,
    );
    if (formElement && submitErrors) {
      focusFirstInvalidConnectionControl(formElement, submitErrors);
    }
  }, [connection, form, isSubmitting, securityOptions, showSubmitValidation]);

  useEffect(() => {
    if (!showSubmitValidation) {
      return;
    }
    let animationFrame = 0;
    const revealFocusedInvalidControl = () => {
      cancelAnimationFrame(animationFrame);
      animationFrame = requestAnimationFrame(() => {
        const activeElement = document.activeElement;
        if (
          activeElement instanceof HTMLElement &&
          activeElement.getAttribute("aria-invalid") === "true" &&
          formElementRef.current?.contains(activeElement)
        ) {
          scrollConnectionControlIntoView(activeElement);
        }
      });
    };
    window.addEventListener("resize", revealFocusedInvalidControl);
    return () => {
      window.removeEventListener("resize", revealFocusedInvalidControl);
      cancelAnimationFrame(animationFrame);
    };
  }, [showSubmitValidation]);

  return (
    <form
      aria-busy={isSubmitting || testing}
      className={cn(DIALOG_FORM_LAYOUT_CLASS_NAME, "overflow-clip")}
      noValidate
      ref={formElementRef}
      onSubmit={(event) => {
        event.preventDefault();
        if (submitLockedRef.current || form.state.isSubmitting) {
          return;
        }
        event.currentTarget
          .querySelector<HTMLButtonElement>('button[type="submit"]')
          ?.focus({ preventScroll: true });
        submitLockedRef.current = true;
        void form
          .handleSubmit()
          .catch(() => undefined)
          .finally(() => {
            submitLockedRef.current = false;
          });
      }}
    >
      <ConnectionFormContent
        announceValidation={announceValidation}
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
        testing={testing}
        validation={validation}
        validationRefreshError={validationRefreshError}
        keyringAvailable={keyringAvailable}
        plaintextConsentRequired={plaintextConsentRequired}
        showSubmitValidation={showSubmitValidation}
        onReviewSubmitValidation={() => {
          const formElement = formElementRef.current;
          const submitErrors = validateConnectionFormSubmit(
            form.state.values,
            connection,
            securityOptions,
          );
          if (formElement && submitErrors) {
            focusFirstInvalidConnectionControl(formElement, submitErrors);
          }
        }}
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
    </form>
  );
}

function focusFirstInvalidConnectionControl(
  formElement: HTMLFormElement,
  submitErrors: ConnectionFormSubmitErrors,
): void {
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

  focusConnectionControl(invalidControl);
}
