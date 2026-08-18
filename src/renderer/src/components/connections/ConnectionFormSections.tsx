/* oxlint-disable jsx-a11y/no-noninteractive-tabindex, jsx-a11y/prefer-tag-over-role -- The focusable group is the keyboard scroll target inside the stock Base ScrollArea. */
import type { ReactElement } from "react";
import { ScrollArea } from "#components/ui/scroll-area";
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

type DedicatedImportProp =
  | "importAwsReadable"
  | "importCandidates"
  | "importError"
  | "importHttpWarningCandidate"
  | "importLoading"
  | "importMode"
  | "importPlaintextCandidate"
  | "importRcloneReadable"
  | "importReturnToManual"
  | "importingCandidateId"
  | "onAcceptImportHttpWarning"
  | "onAcceptImportPlaintextWarning"
  | "onExitImportMode"
  | "onImportCandidate"
  | "onResetImportFeedback";

interface ConnectionFormSectionsProps extends Omit<
  ConnectionFormProps,
  "onSubmit" | DedicatedImportProp
> {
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
  announceValidation,
  canSubmit,
  connection,
  error,
  form,
  importAvailable,
  importUnavailableMessage,
  isSubmitting,
  focusPlaintextConsent,
  submissionPending,
  testing,
  validation,
  validationRefreshError,
  values,
  viewState,
  applyProviderTemplate,
  markAddressingEdited,
  markEndpointEdited,
  markRegionEdited,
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
          importUnavailableMessage={importUnavailableMessage}
          onLoadImports={onLoadImports}
        />
        <ConnectionFormFieldGroups
          connection={connection}
          disabled={submissionPending || testing}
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
