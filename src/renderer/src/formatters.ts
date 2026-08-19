import { formatCount } from "../../shared/model.js";
export {
  formatChecksums,
  formatMetadata,
  formatS3UriForDisplay,
  formatTimestamp,
  isMultipartEtag,
} from "./formatters/objectDetailFormatters.js";
export {
  formatObjectKindLabel,
  formatRowStatus,
  formatRowType,
  formatRowTypeForDisplay,
} from "./formatters/objectRowFormatters.js";

export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return `${formatCount(count)} ${count === 1 ? singular : plural}`;
}

export function formatItemCount(count: number): string {
  return pluralize(count, "item");
}

export function formatSelectionCount(count: number): string {
  return count === 0 ? "No selection" : `${formatCount(count)} selected`;
}
