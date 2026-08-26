import { validateObjectTags } from "../../../../shared/modelMetadata.js";
import {
  hasDuplicateKeyValueKeys,
  keyValueRecordsEqual,
  parseKeyValueLines,
  uniqueTrimmedStrings,
} from "./keyValueDialogState.js";

const DUPLICATE_TAG_KEYS_WARNING = "Tag keys are case-insensitive and must be unique.";

export function tagDialogWarnings(input: string): string[] {
  return uniqueTrimmedStrings([
    ...validateObjectTags(parseKeyValueLines(input)),
    ...(hasDuplicateKeyValueKeys(input, { caseInsensitive: true })
      ? [DUPLICATE_TAG_KEYS_WARNING]
      : []),
  ]);
}

export function tagDialogHasChanges(input: string, original: Record<string, string>): boolean {
  return !keyValueRecordsEqual(parseKeyValueLines(input), original);
}
