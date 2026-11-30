import { SINGLE_COPY_LIMIT_BYTES } from "../../../../shared/constants.js";
import { createObjectNameError } from "../../../../shared/modelCreateObject.js";
import { formatCount } from "../../../../shared/modelFormatting.js";
import {
	buildRenamePlan,
	renameDestinationKeyForRow,
	renamePlanSafetyError,
} from "../../../../shared/modelRenamePlan.js";
import type { ObjectRow, RemoteConflictPolicy, RenamePlan } from "../../../../shared/types.js";
import { isSameDialogSource } from "../../state/dialogSources.js";
import { areObjectRowsEqual, type DialogState, type RenameDialogState } from "../../state/dialogState.js";

// What a rename dialog state means: which of its two forms it shows (one
// object renamed in place, or a selection moved or copied), the plan it would
// queue, and why it cannot be submitted yet.

export interface RenameDialogFormValues {
	destinationBucket: string;
	destinationPrefix: string;
	remoteConflictPolicy: RemoteConflictPolicy;
	singleObjectName: string;
	typed: string;
}

export type RenameDialogFormField = keyof RenameDialogFormValues;

export function renameDialogFormValues(dialog: RenameDialogState): RenameDialogFormValues {
	return {
		destinationBucket: dialog.destinationBucket,
		destinationPrefix: dialog.destinationPrefix,
		remoteConflictPolicy: dialog.remoteConflictPolicy,
		singleObjectName: dialog.singleObjectName ?? "",
		typed: dialog.typed,
	};
}

export function renameDialogWithFormValues(
	dialog: RenameDialogState,
	values: RenameDialogFormValues,
): RenameDialogState {
	return {
		...dialog,
		destinationBucket: values.destinationBucket,
		destinationPrefix: values.destinationPrefix,
		remoteConflictPolicy: values.remoteConflictPolicy,
		singleObjectName: dialog.singleObjectName === undefined ? undefined : values.singleObjectName,
		typed: values.typed,
	};
}

/** An edit starts a new attempt: it drops the error and the claim of a request made on the old values. */
export function renameDialogWithFieldValue<K extends RenameDialogFormField>(
	dialog: RenameDialogState,
	field: K,
	value: RenameDialogFormValues[K],
): RenameDialogState {
	if (field === "singleObjectName" && dialog.singleObjectName === undefined) {
		return dialog;
	}
	const { requestRevision: _requestRevision, ...rest } = dialog;
	return { ...rest, [field]: value, error: undefined };
}

/** Whether `current` is the dialog `expected` was read from, whatever its fields now hold. */
export function isSameRenameDialogScope(
	current: DialogState,
	expected: RenameDialogState,
): current is RenameDialogState {
	return (
		current.kind === "rename" &&
		current.attemptId === expected.attemptId &&
		isSameDialogSource(current.source, expected.source) &&
		areObjectRowsEqual(current.rows, expected.rows) &&
		current.operation === expected.operation &&
		current.typedTarget === expected.typedTarget &&
		current.typedValue === expected.typedValue
	);
}

/** The object a single-object rename dialog renames; undefined for the move/copy form. */
export function singleObjectRenameRow(dialog: RenameDialogState): ObjectRow | undefined {
	const row = dialog.rows[0];
	return dialog.operation === "move" &&
		dialog.rows.length === 1 &&
		row?.type === "object" &&
		dialog.singleObjectName !== undefined
		? row
		: undefined;
}

export function singleObjectRenameDefaultName(row: ObjectRow): string {
	return row.key.slice(row.key.lastIndexOf("/") + 1);
}

export function singleObjectRenameNameError(dialog: RenameDialogState, name: string): string | undefined {
	return createObjectNameError(name, dialog.source.prefix, "text-file");
}

export function singleObjectRenameDestinationKey(dialog: RenameDialogState, row: ObjectRow): string {
	const name = dialog.singleObjectName ?? singleObjectRenameDefaultName(row);
	return `${dialog.source.prefix}${name}`;
}

export function singleObjectRenamePlan(dialog: RenameDialogState, row: ObjectRow): RenamePlan {
	const destinationKey = singleObjectRenameDestinationKey(dialog, row);
	return {
		operation: "move",
		sourceBucket: dialog.source.bucket,
		destinationBucket: dialog.destinationBucket || dialog.source.bucket,
		destinationPrefix: dialog.source.prefix,
		remoteConflictPolicy: dialog.remoteConflictPolicy,
		items: [
			{
				sourceKey: row.key,
				destinationKey,
				size: row.size,
				deleteOriginalAfterCopy: true,
			},
		],
		prefixItems: [],
		requiresMultipartCopy: (row.size ?? 0) > SINGLE_COPY_LIMIT_BYTES,
		warning:
			"S3 rename is copy followed by delete. The original is deleted only after its copy succeeds; partial failure may leave data in both places.",
	};
}

export function batchRenamePlanForDialog(dialog: RenameDialogState): RenamePlan {
	return buildRenamePlan({
		sourceBucket: dialog.source.bucket,
		destinationBucket: effectiveRenameDestinationBucket(dialog),
		sourcePrefix: dialog.rows.some((row) => row.type === "prefix")
			? dialog.rows.find((row) => row.type === "prefix")?.key
			: undefined,
		currentPrefix: dialog.source.prefix,
		destinationPrefix: dialog.destinationPrefix,
		operation: dialog.operation,
		remoteConflictPolicy: dialog.remoteConflictPolicy,
		rows: dialog.rows,
	});
}

export function effectiveRenameDestinationBucket(dialog: RenameDialogState): string {
	return dialog.destinationBucket.trim() || dialog.source.bucket;
}

export function isRenameDisabled(dialog: RenameDialogState): boolean {
	const singleObject = singleObjectRenameRow(dialog);
	if (singleObject) {
		const nextName = dialog.singleObjectName ?? "";
		return (
			singleObjectRenameNameError(dialog, nextName) !== undefined ||
			((dialog.destinationBucket || dialog.source.bucket) === dialog.source.bucket &&
				singleObjectRenameDestinationKey(dialog, singleObject) === singleObject.key)
		);
	}
	return (
		renameDestinationBucketError(dialog) !== undefined ||
		Boolean(dialog.typedValue && dialog.typed !== dialog.typedValue) ||
		Boolean(renamePlanSafetyError(batchRenamePlanForDialog(dialog)))
	);
}

export function renameDestinationBucketError(dialog: RenameDialogState): string | undefined {
	return dialog.destinationBucket.length > 0 && dialog.destinationBucket.trim().length === 0
		? `Enter a bucket name or leave the field empty to use ${dialog.source.bucket}.`
		: undefined;
}

export function batchRenameDestinationError(dialog: RenameDialogState): string | undefined {
	if (renameDestinationBucketError(dialog)) {
		return undefined;
	}
	return renamePlanSafetyError(batchRenamePlanForDialog(dialog));
}

export function renameOverwriteExamples(rows: ObjectRow[], destinationPrefix: string, currentPrefix: string): string[] {
	const examples = rows.slice(0, 3).map((row) => {
		if (row.type === "prefix") {
			return `prefix ${renameDestinationKeyForRow(row, destinationPrefix, currentPrefix)}`;
		}
		return renameDestinationKeyForRow(row, destinationPrefix, currentPrefix);
	});
	const hiddenCount = rows.length - examples.length;
	return hiddenCount > 0 ? [...examples, `${formatCount(hiddenCount)} more target(s)`] : examples;
}
