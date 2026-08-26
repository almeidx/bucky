import type { PreviewResult } from "../../../../shared/types.js";
import { pluralize } from "../../formatters.js";
import type { PreviewRequestView } from "./previewOverlayTypes.js";
import { previewOverlaySubtitle, previewOverlayTitle } from "./previewOverlayPreviewModel.js";

export interface PreviewOverlayHeaderModel {
  findCountLabel: string;
  findInputLabel: string;
  findInputPlaceholder: string;
  findNextLabel: string;
  findPreviousLabel: string;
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
    findInputLabel: "Find in preview",
    findInputPlaceholder: "Find in preview",
    findNextLabel: "Next match",
    findPreviousLabel: "Previous match",
    hasFindMatches: matchCount > 0,
    showFind: preview?.text !== undefined,
    subtitle: previewOverlaySubtitle(preview) ?? "Loading preview",
    subtitleHidden: !preview,
    title: previewOverlayTitle(preview, previewRequest),
  };
}
