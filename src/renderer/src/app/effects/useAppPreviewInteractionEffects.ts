import { usePreviewOverlayEscape } from "../../components/preview/usePreviewOverlayEscape.js";
import { useObjectPreviewOpen } from "../../state/objectDetailsStore.js";
import { usePreviewRequest } from "../../state/requestLifecycleStore.js";
import type { AppInteractionEffectsOptions } from "./appInteractionEffectTypes.js";

interface AppPreviewInteractionEffectsOptions {
  previewActions: AppInteractionEffectsOptions["previewActions"];
}

export function useAppPreviewInteractionEffects({
  previewActions,
}: AppPreviewInteractionEffectsOptions): void {
  const previewOpen = useObjectPreviewOpen();
  const previewRequest = usePreviewRequest();

  usePreviewOverlayEscape({
    onClose: previewActions.closePreviewOverlay,
    open: Boolean(previewOpen || previewRequest),
  });
}
