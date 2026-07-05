import { useEscapeHotkey } from "../../shortcuts/useEscapeHotkey.js";

interface PreviewOverlayEscapeOptions {
  onClose(): void;
  open: boolean;
}

export function usePreviewOverlayEscape({ onClose, open }: PreviewOverlayEscapeOptions): void {
  useEscapeHotkey({ enabled: open, onEscape: onClose });
}
