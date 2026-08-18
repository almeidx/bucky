/* oxlint-disable jsx-a11y/no-noninteractive-tabindex, jsx-a11y/prefer-tag-over-role -- The focusable group is the keyboard scroll target inside the stock Base ScrollArea. */
import type { ReactElement } from "react";
import { ScrollArea } from "#components/ui/scroll-area";
import { DialogScrollableBody } from "../dialogs/DialogScrollableBody.js";
import { DialogFormHeaderGroup } from "../dialogs/DialogFormHeaderGroup.js";
import { ConnectionFormActions } from "./ConnectionFormActions.js";
import { ConnectionFormFieldGroups } from "./ConnectionFormFieldGroups.js";
import { ConnectionFormHeader } from "./ConnectionFormHeader.js";
import { ConnectionFormImportSlot } from "./ConnectionFormImportSlot.js";
import { ConnectionFormSubmitFeedback } from "./ConnectionFormSubmitFeedback.js";
import { ConnectionFormValidationSummary } from "./ConnectionFormValidationSummary.js";
import { ConnectionValidationResult } from "./ConnectionValidationResult.js";
import type { ProviderTemplateFieldUpdates } from "./connectionFormInitialState.js";
import type { ConnectionFormSubmitErrors } from "./connectionFormSubmitValidation.js";
import type { ConnectionFormProps, ConnectionFormValues } from "./connectionFormTypes.js";
import type { ConnectionFormViewState } from "./connectionFormViewState.js";
import type { ConnectionFormApi } from "./useConnectionForm.js";

interface ConnectionFormSectionsProps extends Omit<ConnectionFormProps, "onSubmit"> {
  canSubmit: boolean;
  form: ConnectionFormApi;
  isSubmitting: boolean;
  focusPlaintextConsent: boolean;
  submitErrors?: ConnectionFormSubmitErrors;
  onReviewSubmitValidation(): void;
  values: ConnectionFormValues;
  viewState: ConnectionFormViewState;
  applyProviderTemplate(provider: ConnectionFormValues["provider"]): ProviderTemplateFieldUpdates;
  markAddressingEdited(): void;
  markEndpointEdited(): void;
  markRegionEdited(): void;
}

export function ConnectionFormSections({
  announceValidation,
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
  submitErrors,
  onReviewSubmitValidation,
  testing,
  validation,
  validationRefreshError,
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
      <DialogFormHeaderGroup>
        <ConnectionFormHeader connection={connection} provider={values.provider} />
        <ConnectionFormValidationSummary
          submitErrors={submitErrors}
          onReview={onReviewSubmitValidation}
        />
      </DialogFormHeaderGroup>
      <DialogScrollableBody viewportClassName="scroll-fade overscroll-contain">
        <ConnectionFormSubmitFeedback error={error} isSubmitting={isSubmitting} />
        <ConnectionFormImportSlot
          connection={connection}
          disabled={isSubmitting}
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
          disabled={isSubmitting || testing}
          form={form}
          focusPlaintextConsent={focusPlaintextConsent}
          values={values}
          viewState={viewState}
          applyProviderTemplate={applyProviderTemplate}
          markAddressingEdited={markAddressingEdited}
          markEndpointEdited={markEndpointEdited}
          markRegionEdited={markRegionEdited}
        />
      </DialogScrollableBody>
      <div className="flex min-h-0 flex-col gap-4">
        {connection && (
          <section aria-label="Connection test feedback" className="min-h-0">
            <ScrollArea
              className="max-h-[min(12rem,30vh)]"
              viewportClassName="max-h-[min(12rem,30vh)] pr-3"
            >
              <div
                aria-label="Scrollable connection test feedback"
                className="rounded-md outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
                role="group"
                tabIndex={0}
              >
                <ConnectionValidationResult
                  announceValidation={announceValidation}
                  connection={connection}
                  testing={testing}
                  validation={validation}
                  validationRefreshError={validationRefreshError}
                />
              </div>
            </ScrollArea>
          </section>
        )}
        <ConnectionFormActions
          canSubmit={canSubmit}
          connection={connection}
          isSubmitting={isSubmitting}
          testing={testing}
          onRemove={onRemove}
          onTest={onTest}
        />
      </div>
    </>
  );
}
