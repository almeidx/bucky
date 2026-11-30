import { DUPLICATE_TAG_KEYS_WARNING, validateObjectTags } from "../../../../../shared/modelMetadata.js";
import { areStringRecordsEqual } from "../../../state/dialogState.js";
import { hasDuplicateKeyValueKeys, parseKeyValueLines, uniqueTrimmedStrings } from "../keyValueDialogState.js";

export function tagDialogWarnings(input: string): string[] {
	return uniqueTrimmedStrings([
		...validateObjectTags(parseKeyValueLines(input)),
		...(hasDuplicateKeyValueKeys(input, { caseInsensitive: true }) ? [DUPLICATE_TAG_KEYS_WARNING] : []),
	]);
}

export function tagDialogHasChanges(input: string, original: Record<string, string>): boolean {
	return !areStringRecordsEqual(parseKeyValueLines(input), original);
}
