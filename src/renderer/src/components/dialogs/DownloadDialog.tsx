import { Download } from "lucide-react";
import { type ReactElement } from "react";
import { Button } from "#components/ui/button";
import { FieldGroup } from "../ui/field.js";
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

  return (
    <form
      className="dialog-stack"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <h2>Download</h2>
      <p>{model.summary}</p>
      {model.prefixDiscoveryMessage && <p>{model.prefixDiscoveryMessage}</p>}
      <FieldGroup>
        <DownloadDestinationControls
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
      <Button aria-label={model.startButton.ariaLabel} type="submit" variant="outline">
        <Download data-icon="inline-start" />
        {model.startButton.label}
      </Button>
    </form>
  );
}
