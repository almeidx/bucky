import type { ReactElement } from "react";
import type { ObjectRow } from "../../../../shared/types.js";
import { isActiveDialogSource } from "../../state/dialogSourceActiveGuards.js";
import { useObjectPreview, useObjectPreviewTarget } from "../../state/objectDetailsStore.js";
import { getRendererActiveTab } from "../../state/rendererSnapshotStore.js";
import type { DownloadRequestActions } from "../transfers/downloadRequestActions.js";
import { usePreviewRequest } from "../../state/requestLifecycleStore.js";
import { PreviewOverlay } from "../preview/PreviewOverlay.js";

export interface AppPreviewOverlayProps {
  onCancel(): void;
  onClose(): void;
  requestDownload: DownloadRequestActions["requestDownload"];
}

export function AppPreviewOverlay({
  onCancel,
  onClose,
  requestDownload,
}: AppPreviewOverlayProps): ReactElement | null {
  const preview = useObjectPreview();
  const previewTarget = useObjectPreviewTarget();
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
      onDownload={() => {
        if (!previewTarget || !isActiveDialogSource(getRendererActiveTab(), previewTarget.source)) {
          return;
        }
        void requestDownload(false, [previewDownloadRow(previewTarget.key)], previewTarget.source);
      }}
    />
  );
}

function previewDownloadRow(key: string): ObjectRow {
  return {
    id: `object:${key}`,
    type: "object",
    key,
    displayName: key,
  };
}
