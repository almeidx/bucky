import type { PreviewResult } from "../../../../shared/types.js";
import { pluralize } from "../../formatters.js";
import type { PreviewRequestView } from "./previewOverlayTypes.js";
import { previewOverlaySubtitle, previewOverlayTitle } from "./previewOverlayPreviewModel.js";

export interface PreviewOverlayHeaderModel {
  findCountLabel: string;
  findInputLabel: string;
  findInputPlaceholder: string;
  subtitle: string;
  title: string;
}

export function buildPreviewOverlayHeaderModel({
  findQuery,
  matchCount,
  preview,
  previewRequest,
}: {
  findQuery: string;
  matchCount: number;
  preview?: PreviewResult;
  previewRequest?: PreviewRequestView;
}): PreviewOverlayHeaderModel {
  return {
    findCountLabel: findQuery ? pluralize(matchCount, "match", "matches") : "",
    findInputLabel: "Find in preview",
    findInputPlaceholder: "Find in preview",
    subtitle: previewOverlaySubtitle(preview),
    title: previewOverlayTitle(preview, previewRequest),
  };
}
