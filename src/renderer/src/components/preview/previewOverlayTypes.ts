import type { PreviewResult } from "../../../../shared/types.js";

export interface PreviewRequestView {
	key: string;
	canceling: boolean;
}

export interface PreviewOverlayProps {
	preview?: PreviewResult;
	previewRequest?: PreviewRequestView;
	onCancel: () => void;
	onClose: () => void;
	onDownload: () => void;
}
