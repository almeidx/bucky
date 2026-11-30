import { formatBytes } from "../../../../shared/modelFormatting.js";
import type { PreviewResult } from "../../../../shared/types.js";
import { pluralize } from "../../formatters/countFormatters.js";

export interface PreviewRequestView {
	key: string;
	canceling: boolean;
}

export interface PreviewOverlayHeaderModel {
	findCountLabel: string;
	hasFindMatches: boolean;
	showFind: boolean;
	subtitle: string;
	subtitleHidden: boolean;
	title: string;
}

export function buildPreviewOverlayHeaderModel({
	activeMatchIndex,
	findQuery,
	matchCount,
	preview,
	previewRequest,
}: {
	activeMatchIndex: number;
	findQuery: string;
	matchCount: number;
	preview?: PreviewResult;
	previewRequest?: PreviewRequestView;
}): PreviewOverlayHeaderModel {
	return {
		findCountLabel: findQuery
			? matchCount > 0
				? `${activeMatchIndex + 1} of ${matchCount}`
				: pluralize(0, "match", "matches")
			: "",
		hasFindMatches: matchCount > 0,
		showFind: preview?.text !== undefined,
		subtitle: previewOverlaySubtitle(preview) ?? "Loading preview",
		subtitleHidden: !preview,
		title: previewOverlayTitle(preview, previewRequest),
	};
}

export function previewOverlayTitle(
	preview: PreviewResult | undefined,
	previewRequest: PreviewRequestView | undefined,
): string {
	return preview?.title ?? previewRequest?.key ?? "Preview";
}

export function previewOverlaySubtitle(preview: PreviewResult | undefined): string | undefined {
	return preview ? `${formatPreviewKind(preview)} · ${formatBytes(preview.bytesFetched)} read` : undefined;
}

export function formatPreviewKind(preview: PreviewResult): string {
	if (preview.kind === "image" && isSafeImagePreviewDataUrl(preview.dataUrl)) {
		return "Image preview";
	}
	if (preview.text !== undefined) {
		return "Text preview";
	}
	if (preview.kind === "error") {
		return "Preview error";
	}
	return "Preview";
}

export const PREVIEW_UNAVAILABLE_MESSAGE = "Preview unavailable.";

export type PreviewOverlayBodyModel =
	| { kind: "loading"; message: string }
	| { alt: string; dataUrl: string; kind: "image" }
	| { kind: "text"; text: string }
	| { kind: "message"; message: string };

export function buildPreviewOverlayBodyModel(preview: PreviewResult | undefined): PreviewOverlayBodyModel {
	if (!preview) {
		return { kind: "loading", message: "Loading preview" };
	}
	if (preview.kind === "image" && isSafeImagePreviewDataUrl(preview.dataUrl)) {
		return { alt: preview.title, dataUrl: preview.dataUrl, kind: "image" };
	}
	if (preview.text !== undefined) {
		return { kind: "text", text: preview.text };
	}
	return { kind: "message", message: preview.message ?? PREVIEW_UNAVAILABLE_MESSAGE };
}

export function isSafeImagePreviewDataUrl(value: string | undefined): value is string {
	return typeof value === "string" && /^data:image\/(?:gif|jpeg|png|webp);base64,[a-z0-9+/]+=*$/iu.test(value);
}

export interface PreviewOverlayFooterModel {
	cancelButton?: {
		ariaLabel: string;
		disabled: boolean;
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
	};
}
