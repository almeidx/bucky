import { useStore } from "@tanstack/react-form";
import { Download } from "lucide-react";
import { type ReactElement } from "react";
import { Button } from "#components/ui/button";
import { Spinner } from "#components/ui/spinner";
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../ui/dialog.js";
import { FieldGroup } from "../ui/field.js";
import { DIALOG_FORM_LAYOUT_CLASS_NAME, DialogScrollableBody } from "./DialogScrollableBody.js";
import { DownloadDestinationControls } from "./DownloadDestinationControls.js";
import { DownloadOptionsControls } from "./DownloadOptionsControls.js";
import type { DownloadConflictPolicy, DownloadDialogModel } from "./dialogContentState.js";
import { useDownloadDialogForm } from "./useDownloadDialogForm.js";

export function DownloadDialog({
  alwaysAsk,
  conflictPolicy,
  destination,
  model,
  rememberDefault,
  chooseDestination,
  chooseFileDestination,
  confirmDownload,
  onAlwaysAskChange,
  onConflictPolicyChange,
  onDestinationChange,
  onRememberDefaultChange,
}: {
  alwaysAsk: boolean;
  conflictPolicy: DownloadConflictPolicy;
  destination: string;
  model: DownloadDialogModel;
  rememberDefault: boolean;
  chooseDestination(): void | Promise<void>;
  chooseFileDestination(): void | Promise<void>;
  confirmDownload(): void | Promise<void>;
  onAlwaysAskChange(alwaysAsk: boolean): void;
  onConflictPolicyChange(policy: DownloadConflictPolicy): void;
  onDestinationChange(destination: string): void;
  onRememberDefaultChange(rememberDefault: boolean): void;
}): ReactElement {
  const form = useDownloadDialogForm({
    confirmDownload,
    dialog: { alwaysAsk, conflictPolicy, destination, rememberDefault },
  });
  const isSubmitting = useStore(form.store, (state) => state.isSubmitting);

  return (
    <form
      aria-busy={isSubmitting}
      className={DIALOG_FORM_LAYOUT_CLASS_NAME}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (form.state.isSubmitting) {
          return;
        }
        void form.handleSubmit();
      }}
    >
      <DialogHeader>
        <DialogTitle>Download</DialogTitle>
        <DialogDescription>
          {model.summary}
          {model.prefixDiscoveryMessage && ` ${model.prefixDiscoveryMessage}`}
        </DialogDescription>
      </DialogHeader>
      <form.Subscribe selector={(state) => [state.canSubmit, state.isSubmitting] as const}>
        {([canSubmit, isSubmitting]) => (
          <>
            <DialogScrollableBody>
              <FieldGroup>
                <DownloadDestinationControls
                  disabled={isSubmitting}
                  form={form}
                  model={model}
                  chooseDestination={chooseDestination}
                  chooseFileDestination={chooseFileDestination}
                  onDestinationChange={onDestinationChange}
                />
                <DownloadOptionsControls
                  form={form}
                  model={model}
                  onAlwaysAskChange={onAlwaysAskChange}
                  onConflictPolicyChange={onConflictPolicyChange}
                  onRememberDefaultChange={onRememberDefaultChange}
                />
              </FieldGroup>
            </DialogScrollableBody>
            <DialogFooter>
              <Button
                aria-label={isSubmitting ? "Starting download" : model.startButton.ariaLabel}
                disabled={!canSubmit || isSubmitting}
                type="submit"
              >
                {isSubmitting ? (
                  <Spinner data-icon="inline-start" />
                ) : (
                  <Download data-icon="inline-start" />
                )}
                {isSubmitting ? "Starting" : model.startButton.label}
              </Button>
            </DialogFooter>
          </>
        )}
      </form.Subscribe>
    </form>
  );
}
