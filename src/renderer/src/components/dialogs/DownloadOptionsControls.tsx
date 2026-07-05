import { type ReactElement } from "react";
import { DownloadConflictPolicyControl } from "./DownloadConflictPolicyControl.js";
import { DownloadPreferenceControls } from "./DownloadPreferenceControls.js";
import type { DownloadConflictPolicy, DownloadDialogModel } from "./dialogContentState.js";
import type { DownloadDialogFormApi } from "./useDownloadDialogForm.js";

interface DownloadOptionsControlsProps {
  form: DownloadDialogFormApi;
  model: Pick<DownloadDialogModel, "conflictPolicyOptions" | "showRememberDefault">;
  onAlwaysAskChange(alwaysAsk: boolean): void;
  onConflictPolicyChange(policy: DownloadConflictPolicy): void;
  onRememberDefaultChange(rememberDefault: boolean): void;
}

export function DownloadOptionsControls({
  form,
  model,
  onAlwaysAskChange,
  onConflictPolicyChange,
  onRememberDefaultChange,
}: DownloadOptionsControlsProps): ReactElement {
  return (
    <>
      <DownloadConflictPolicyControl
        form={form}
        options={model.conflictPolicyOptions}
        onConflictPolicyChange={onConflictPolicyChange}
      />
      <DownloadPreferenceControls
        form={form}
        showRememberDefault={model.showRememberDefault}
        onAlwaysAskChange={onAlwaysAskChange}
        onRememberDefaultChange={onRememberDefaultChange}
      />
    </>
  );
}
