import { formatCount } from "../../../../shared/modelFormatting.js";
import type {
	BrowseTabState,
	DirectJumpResult,
	ListPrefixResult,
	NormalizedError,
	ObjectRow,
} from "../../../../shared/types.js";
import { directJumpBucketForPath } from "../../components/dialogs/dialogHelpers.js";
import { historyForDestination } from "../../state/browseTabNavigationHelpers.js";
import type { DialogSource } from "../../state/dialogSources.js";
import { DIRECT_JUMP_RESOLVING_STATUS, type ObjectPageState } from "../../state/objectPageStore.js";
import { normalizedProviderError, userActionErrorMessage } from "../state/appErrorState.js";

export const STALE_DIRECT_JUMP_STATUS = "Path context changed. Submit the path again to continue.";

export function directJumpObjectPageForRows(rows: ListPrefixResult, reachedCeiling: boolean): ObjectPageState {
	const status = reachedCeiling
		? `Loaded ${formatCount(rows.rows.length)} rows; row soft ceiling reached.`
		: rows.statusMessage;
	return {
		rows: rows.rows,
		continuationToken: rows.continuationToken,
		continuationMessage: rows.isTruncated ? status : undefined,
		continuationStatus: reachedCeiling ? "row-ceiling" : undefined,
		isTruncated: rows.isTruncated,
		loading: false,
		status,
		fullyLoaded: !rows.isTruncated,
	};
}

export function resolvingDirectJumpObjectPage(
	current: ObjectPageState,
	feedbackTarget: "field" | "page" = "page",
	submittedValue?: string,
): ObjectPageState {
	return {
		...current,
		continuationMessage: undefined,
		continuationStatus: undefined,
		directJumpFeedback: feedbackTarget,
		directJumpFieldError: undefined,
		directJumpPreviousStatus: current.directJumpFeedback ? current.directJumpPreviousStatus : current.status,
		directJumpSubmittedValue: feedbackTarget === "field" ? submittedValue : undefined,
		loading: true,
		status: DIRECT_JUMP_RESOLVING_STATUS,
	};
}

export function resolvedDirectJumpObjectPage(current: ObjectPageState): ObjectPageState {
	const {
		directJumpFeedback: _,
		directJumpFieldError: __,
		directJumpPreviousStatus,
		directJumpSubmittedValue: ___,
		...page
	} = current;
	return {
		...page,
		loading: false,
		status: directJumpPreviousStatus ?? current.status,
	};
}

export function failedDirectJumpObjectPage(
	status: string,
	fieldLocal: boolean,
): (current: ObjectPageState) => ObjectPageState {
	return (current) => {
		const page = resolvedDirectJumpObjectPage(current);
		return fieldLocal
			? {
					...page,
					directJumpFeedback: "field",
					directJumpFieldError: status,
					directJumpPreviousStatus: current.directJumpPreviousStatus,
					directJumpSubmittedValue: current.directJumpSubmittedValue,
				}
			: { ...page, status };
	};
}

export function failedDirectJumpTabUpdateObjectPage(
	error: unknown,
	fieldLocal: boolean,
): (current: ObjectPageState) => ObjectPageState {
	return failedDirectJumpObjectPage(`Path update failed: ${userActionErrorMessage(error)}`, fieldLocal);
}

export function staleDirectJumpObjectPage(current: ObjectPageState): ObjectPageState {
	const {
		directJumpFeedback: _,
		directJumpFieldError: __,
		directJumpPreviousStatus: ___,
		directJumpSubmittedValue: ____,
		...page
	} = current;
	return {
		...page,
		loading: false,
		status: STALE_DIRECT_JUMP_STATUS,
	};
}

export function isResolvingFieldDirectJumpObjectPage(
	page: Pick<ObjectPageState, "directJumpFeedback" | "loading" | "status">,
): boolean {
	return page.directJumpFeedback === "field" && page.loading && page.status === DIRECT_JUMP_RESOLVING_STATUS;
}

export interface DirectJumpResultPlan {
	nextTab: BrowseTabState;
	selectedRow: ObjectRow | undefined;
	targetSource: DialogSource;
}

export function selectedDirectJumpRow(result: Pick<DirectJumpResult, "rows" | "selectedKey">): ObjectRow | undefined {
	return result.selectedKey && result.rows
		? result.rows.rows.find((row) => row.key === result.selectedKey && row.type !== "prefix")
		: undefined;
}

export function directJumpTargetSource(
	source: DialogSource,
	result: Pick<DirectJumpResult, "bucket" | "prefix">,
): DialogSource {
	return {
		tabId: source.tabId,
		connectionId: source.connectionId,
		bucket: result.bucket,
		prefix: result.prefix,
	};
}

export function directJumpTabState(
	tab: BrowseTabState,
	result: Pick<DirectJumpResult, "bucket" | "prefix" | "selectedKey">,
	selectedRow: ObjectRow | undefined,
): BrowseTabState {
	const destination = {
		connectionId: tab.connectionId,
		bucket: result.bucket,
		prefix: result.prefix,
	};

	return {
		...tab,
		bucket: result.bucket,
		prefix: result.prefix,
		sort: undefined,
		selectedKeys: result.selectedKey ? [result.selectedKey] : [],
		selectedRowIds: selectedRow ? [selectedRow.id] : [],
		loaded: true,
		...historyForDestination(tab, destination),
	};
}

export function directJumpResultPlan(
	tab: BrowseTabState,
	source: DialogSource,
	result: DirectJumpResult,
): DirectJumpResultPlan {
	const selectedRow = selectedDirectJumpRow(result);
	return {
		nextTab: directJumpTabState(tab, result, selectedRow),
		selectedRow,
		targetSource: directJumpTargetSource(source, result),
	};
}

interface DirectJumpFailurePlan {
	failedBucket: string;
	normalizedError?: NormalizedError;
	regionAdoptionBucket: string;
	status: string;
}

export function directJumpFailurePlan(currentBucket: string, path: string, error: unknown): DirectJumpFailurePlan {
	const normalizedError = normalizedProviderError(error);
	const regionAdoptionBucket = directJumpBucketForPath(currentBucket, path);
	return {
		failedBucket: regionAdoptionBucket || currentBucket,
		normalizedError,
		regionAdoptionBucket,
		status: normalizedError?.message ?? (error instanceof Error ? error.message : "Path jump failed."),
	};
}
