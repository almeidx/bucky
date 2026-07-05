import { Check, X } from "lucide-react";
import type { ReactElement } from "react";
import { AppButton } from "../ui/AppButton.js";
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
    <footer className="preview-popover-actions">
      {model.cancelButton && (
        <AppButton
          aria-label={model.cancelButton.ariaLabel}
          disabled={model.cancelButton.disabled}
          onClick={onCancel}
          variant="secondary"
        >
          <X />
          {model.cancelButton.label}
        </AppButton>
      )}
      <AppButton aria-label={model.closeButton.ariaLabel} onClick={onClose} variant="primary">
        <Check />
        {model.closeButton.label}
      </AppButton>
    </footer>
  );
}
