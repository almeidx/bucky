import { formatCount } from "../../../shared/modelFormatting.js";

export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
	return `${formatCount(count)} ${count === 1 ? singular : plural}`;
}

export function formatSelectionCount(count: number): string {
	return count === 0 ? "No selection" : `${formatCount(count)} selected`;
}
