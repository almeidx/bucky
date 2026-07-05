import type { PreviewRequestView } from "./previewOverlayTypes.js";

export interface PreviewOverlayFooterModel {
  cancelButton?: {
    ariaLabel: string;
    disabled: boolean;
    label: string;
  };
  closeButton: {
    ariaLabel: string;
    label: string;
  };
}

export function buildPreviewOverlayFooterModel(
  previewRequest: PreviewRequestView | undefined,
): PreviewOverlayFooterModel {
  return {
    cancelButton: previewRequest
      ? {
          ariaLabel: "Cancel preview",
          disabled: previewRequest.canceling,
          label: previewRequest.canceling ? "Canceling" : "Cancel",
        }
      : undefined,
    closeButton: {
      ariaLabel: "Close preview",
      label: "Close",
    },
  };
}
