import { useStore } from "@tanstack/react-form";
import { Download } from "lucide-react";
import type { ReactElement } from "react";
import { Button } from "#components/ui/button";
import { Spinner } from "#components/ui/spinner";
import { DialogDescription, DialogHeader, DialogTitle } from "../ui/dialog.js";
import { FieldGroup } from "../ui/field.js";
import { DIALOG_FORM_LAYOUT_CLASS_NAME, DialogScrollableBody } from "./DialogScrollableBody.js";
import { DialogFormCancelButton } from "./DialogFormCancelButton.js";
import { DialogFormFooter } from "./DialogFormFooter.js";
import { DialogFormHeaderGroup } from "./DialogFormHeaderGroup.js";
import { DownloadDestinationControls } from "./DownloadDestinationControls.js";
import { DownloadOptionsControls } from "./DownloadOptionsControls.js";
import type { DownloadPathLayout } from "../../../../shared/types.js";
import type { DownloadConflictPolicy, DownloadDialogModel } from "./dialogContentState.js";
import { useDownloadDialogForm } from "./useDownloadDialogForm.js";
import { useDownloadAttempt } from "../../state/requestLifecycleStore.js";
import {
  downloadAttemptStatus,
  DOWNLOAD_START_BUTTON_ID,
} from "../transfers/downloadAttemptLifecycle.js";

export function DownloadDialog({
  alwaysAsk,
  conflictPolicy,
  destination,
  error,
  model,
  pathLayout,
  rememberDefault,
  chooseDestination,
  chooseFileDestination,
  confirmDownload,
  onAlwaysAskChange,
  onConflictPolicyChange,
  onDestinationChange,
  onPathLayoutChange,
  onRememberDefaultChange,
}: {
  alwaysAsk: boolean;
  conflictPolicy: DownloadConflictPolicy;
  destination: string;
  error?: string;
  model: DownloadDialogModel;
  pathLayout: DownloadPathLayout;
  rememberDefault: boolean;
  chooseDestination(): void | Promise<void>;
  chooseFileDestination(): void | Promise<void>;
  confirmDownload(): void | Promise<void>;
  onAlwaysAskChange(alwaysAsk: boolean): void;
  onConflictPolicyChange(policy: DownloadConflictPolicy): void;
  onDestinationChange(destination: string): void;
  onPathLayoutChange(pathLayout: DownloadPathLayout): void;
  onRememberDefaultChange(rememberDefault: boolean): void;
}): ReactElement {
  const form = useDownloadDialogForm({
    confirmDownload,
    dialog: { alwaysAsk, conflictPolicy, destination, pathLayout, rememberDefault },
  });
  const isSubmitting = useStore(form.store, (state) => state.isSubmitting);
  const downloadAttempt = useDownloadAttempt();
  const isBusy = isSubmitting || Boolean(downloadAttempt);
  const submitPendingLabel = (() => {
    switch (downloadAttempt?.phase) {
      case "choosing-directory":
        return "Choosing folder";
      case "choosing-file":
        return "Choosing file";
      case "saving-preferences":
        return "Saving preferences";
      default:
        return "Starting";
    }
  })();

  return (
    <form
      aria-busy={isBusy}
      className={DIALOG_FORM_LAYOUT_CLASS_NAME}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (form.state.isSubmitting || downloadAttempt) {
          return;
        }
        void form.handleSubmit();
      }}
    >
      <DialogFormHeaderGroup error={error}>
        <DialogHeader>
          <DialogTitle>Download</DialogTitle>
          <DialogDescription>{model.summary}</DialogDescription>
        </DialogHeader>
      </DialogFormHeaderGroup>
      <form.Subscribe selector={(state) => [state.canSubmit, state.isSubmitting] as const}>
        {([canSubmit, isSubmitting]) => (
          <>
            <DialogScrollableBody>
              <FieldGroup data-disabled={isBusy || undefined}>
                <DownloadDestinationControls
                  disabled={isBusy}
                  pendingPhase={isSubmitting ? undefined : downloadAttempt?.phase}
                  form={form}
                  model={model}
                  chooseDestination={chooseDestination}
                  chooseFileDestination={chooseFileDestination}
                  onDestinationChange={onDestinationChange}
                />
                <DownloadOptionsControls
                  disabled={isBusy}
                  form={form}
                  model={model}
                  onAlwaysAskChange={onAlwaysAskChange}
                  onConflictPolicyChange={onConflictPolicyChange}
                  onPathLayoutChange={onPathLayoutChange}
                  onRememberDefaultChange={onRememberDefaultChange}
                />
              </FieldGroup>
            </DialogScrollableBody>
            <DialogFormFooter>
              <DialogFormCancelButton disabled={isBusy} />
              <Button
                aria-label={
                  isSubmitting
                    ? downloadAttempt
                      ? downloadAttemptStatus(downloadAttempt.phase)
                      : "Starting download"
                    : model.startButton.ariaLabel
                }
                disabled={!canSubmit || isBusy}
                id={DOWNLOAD_START_BUTTON_ID}
                type="submit"
              >
                {isSubmitting ? (
                  <Spinner aria-hidden="true" data-icon="inline-start" />
                ) : (
                  <Download data-icon="inline-start" />
                )}
                {isSubmitting ? submitPendingLabel : model.startButton.label}
              </Button>
            </DialogFormFooter>
          </>
        )}
      </form.Subscribe>
    </form>
  );
}
