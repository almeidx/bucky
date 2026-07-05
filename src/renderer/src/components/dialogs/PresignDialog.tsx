import { KeyRound } from "lucide-react";
import { type ReactElement } from "react";
import type { PresignResult } from "../../../../shared/types.js";
import { AppButton } from "../ui/AppButton.js";
import { PresignDialogFields } from "./PresignDialogFields.js";
import { PresignDialogResult } from "./PresignDialogResult.js";
import { usePresignDialogForm } from "./usePresignDialogForm.js";

export function PresignDialog({
  expires,
  filename,
  result,
  confirmPresign,
  copyPresignedUrl,
  onExpiresChange,
  onFilenameChange,
}: {
  expires: number;
  filename: string;
  result?: PresignResult;
  confirmPresign(): void | Promise<void>;
  copyPresignedUrl(url: string): void;
  onExpiresChange(expires: number): void;
  onFilenameChange(filename: string): void;
}): ReactElement {
  const form = usePresignDialogForm({ confirmPresign, expires, filename });

  return (
    <form
      className="dialog-stack"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <h2>Presigned GET</h2>
      <PresignDialogFields
        form={form}
        onExpiresChange={onExpiresChange}
        onFilenameChange={onFilenameChange}
      />
      <AppButton aria-label="Generate presigned URL" type="submit">
        <KeyRound />
        Generate
      </AppButton>
      <PresignDialogResult result={result} copyPresignedUrl={copyPresignedUrl} />
    </form>
  );
}
