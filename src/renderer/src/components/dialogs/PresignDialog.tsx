import { useStore } from "@tanstack/react-form";
import { KeyRound } from "lucide-react";
import { type ReactElement } from "react";
import { Button } from "#components/ui/button";
import { Spinner } from "#components/ui/spinner";
import type { PresignResult } from "../../../../shared/types.js";
import { DialogFooter, DialogHeader, DialogTitle } from "../ui/dialog.js";
import { DIALOG_FORM_LAYOUT_CLASS_NAME, DialogScrollableBody } from "./DialogScrollableBody.js";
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
        <DialogTitle>Presigned GET</DialogTitle>
      </DialogHeader>
      <DialogScrollableBody>
        <PresignDialogFields
          form={form}
          onExpiresChange={onExpiresChange}
          onFilenameChange={onFilenameChange}
        />
        <PresignDialogResult result={result} copyPresignedUrl={copyPresignedUrl} />
      </DialogScrollableBody>
      <DialogFooter>
        <form.Subscribe selector={(state) => [state.canSubmit, state.isSubmitting] as const}>
          {([canSubmit, isSubmitting]) => (
            <Button
              aria-label={isSubmitting ? "Generating presigned URL" : "Generate presigned URL"}
              disabled={!canSubmit || isSubmitting}
              type="submit"
            >
              {isSubmitting ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <KeyRound data-icon="inline-start" />
              )}
              {isSubmitting ? "Generating" : "Generate"}
            </Button>
          )}
        </form.Subscribe>
      </DialogFooter>
    </form>
  );
}
