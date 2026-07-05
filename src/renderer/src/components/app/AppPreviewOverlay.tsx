import type { ReactElement } from "react";
import { useObjectPreview } from "../../state/objectDetailsStore.js";
import { usePreviewRequest } from "../../state/requestLifecycleStore.js";
import { PreviewOverlay } from "../preview/PreviewOverlay.js";

export interface AppPreviewOverlayProps {
  onCancel(): void;
  onClose(): void;
  requestDownload(): void | Promise<void>;
}

export function AppPreviewOverlay({
  onCancel,
  onClose,
  requestDownload,
}: AppPreviewOverlayProps): ReactElement | null {
  const preview = useObjectPreview();
  const previewRequest = usePreviewRequest();

  if (!preview && !previewRequest) {
    return null;
  }

  return (
    <PreviewOverlay
      preview={preview}
      previewRequest={previewRequest}
      onCancel={onCancel}
      onClose={onClose}
      onDownload={() => void requestDownload()}
    />
  );
}
