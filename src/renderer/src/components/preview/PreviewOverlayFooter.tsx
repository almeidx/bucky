import { Check, X } from "lucide-react";
import type { ReactElement } from "react";
import { Button } from "#components/ui/button";
import { DialogFooter } from "#components/ui/dialog";
import { Spinner } from "#components/ui/spinner";
import type { PreviewOverlayFooterModel } from "./previewOverlayFooterModel.js";

interface PreviewOverlayFooterProps {
  model: PreviewOverlayFooterModel;
  onCancel(): void;
  onClose(): void;
}

export function PreviewOverlayFooter({
  model,
  onCancel,
  onClose,
}: PreviewOverlayFooterProps): ReactElement {
  return (
    <DialogFooter>
      {model.cancelButton && (
        <Button
          aria-label={model.cancelButton.ariaLabel}
          disabled={model.cancelButton.disabled}
          onClick={onCancel}
          type="button"
          variant="secondary"
        >
          {model.cancelButton.disabled ? (
            <Spinner data-icon="inline-start" />
          ) : (
            <X data-icon="inline-start" />
          )}
          {model.cancelButton.label}
        </Button>
      )}
      <Button aria-label={model.closeButton.ariaLabel} onClick={onClose} type="button">
        <Check data-icon="inline-start" />
        {model.closeButton.label}
      </Button>
    </DialogFooter>
  );
}
