import { useEscapeHotkey } from "../../hooks/shortcuts/useEscapeHotkey.js";

interface PreviewOverlayEscapeOptions {
  onClose(): void;
  open: boolean;
}

export function usePreviewOverlayEscape({ onClose, open }: PreviewOverlayEscapeOptions): void {
  useEscapeHotkey({ enabled: open, onEscape: onClose });
}
