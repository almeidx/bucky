import type { ReactElement } from "react";
import { Button } from "#components/ui/button";
import { Spinner } from "#components/ui/spinner";
import { Tooltip, TooltipContent, TooltipTrigger } from "#components/ui/tooltip";
import { estimateLoadAll } from "../../../../shared/modelPlans.js";
import { requestLoadAll } from "../../app/load-all/loadAll.js";
import type { LoadAllReason } from "../../app/load-all/loadAllTypes.js";
import type { ObjectPageState } from "../../state/objectPageStore.js";
import { type LoadAllRequestState, useLoadAllRequest } from "../../state/requestLifecycleStore.js";
import { cancelLoadAll } from "./workspaceToolbarActions.js";

const FILTER_SCOPE_DESCRIPTION_ID = "toolbar-load-all-filter-scope";

interface WorkspaceToolbarLoadStatusProps {
	filterText: string;
	page: ObjectPageState;
}

export function WorkspaceToolbarLoadStatus({ filterText, page }: WorkspaceToolbarLoadStatusProps): ReactElement | null {
	const loadAllRequest = useLoadAllRequest();
	const model = buildWorkspaceToolbarLoadStatusModel({ filterText, loadAllRequest, page });
	const loadAllAction = model.loadAllAction;
	if (!loadAllAction) {
		return null;
	}

	const button = (
		<Button
			aria-busy={loadAllAction.busy}
			aria-describedby={
				loadAllAction.kind === "request" && loadAllAction.description ? FILTER_SCOPE_DESCRIPTION_ID : undefined
			}
			aria-label={loadAllAction.ariaLabel}
			className="aria-disabled:opacity-50"
			disabled={loadAllAction.disabled}
			focusableWhenDisabled
			size="lg"
			type="button"
			variant="outline"
			onClick={() => {
				if (loadAllAction.kind === "cancel") {
					cancelLoadAll();
				} else {
					requestLoadAll(loadAllAction.reason);
				}
			}}
		>
			{loadAllAction.busy && <Spinner aria-hidden="true" data-icon="inline-start" />}
			{loadAllAction.label}
		</Button>
	);

	return (
		<>
			{loadAllAction.kind === "request" && loadAllAction.description && (
				<span className="sr-only" id={FILTER_SCOPE_DESCRIPTION_ID}>
					{loadAllAction.description}
				</span>
			)}
			<Tooltip>
				<TooltipTrigger render={button} />
				{loadAllAction.kind === "request" && <TooltipContent>{loadAllAction.title}</TooltipContent>}
			</Tooltip>
		</>
	);
}

export interface WorkspaceToolbarLoadStatusModel {
	loadAllAction?: WorkspaceToolbarLoadAllAction;
}

interface WorkspaceToolbarLoadAllActionBase {
	ariaLabel: string;
	busy: boolean;
	disabled: boolean;
	label: string;
}

export type WorkspaceToolbarLoadAllAction = WorkspaceToolbarLoadAllActionBase &
	(
		| { kind: "cancel"; reason?: undefined }
		| {
				description?: string;
				kind: "request";
				reason: LoadAllReason;
				title: string;
		  }
	);

export interface WorkspaceToolbarLoadStatusModelOptions {
	filterText: string;
	loadAllRequest?: LoadAllRequestState;
	page: Pick<ObjectPageState, "fullyLoaded" | "isTruncated" | "rows">;
}

export function buildWorkspaceToolbarLoadStatusModel({
	filterText,
	loadAllRequest,
	page,
}: WorkspaceToolbarLoadStatusModelOptions): WorkspaceToolbarLoadStatusModel {
	return {
		loadAllAction: loadAllActionForPage(page, Boolean(filterText.trim()), loadAllRequest),
	};
}

function loadAllActionForPage(
	page: Pick<ObjectPageState, "fullyLoaded" | "isTruncated" | "rows">,
	filtered: boolean,
	loadAllRequest: LoadAllRequestState | undefined,
): WorkspaceToolbarLoadAllAction | undefined {
	if (loadAllRequest) {
		return {
			ariaLabel: loadAllRequest.canceling ? "Canceling load all rows" : "Cancel load all rows",
			busy: true,
			disabled: loadAllRequest.canceling,
			kind: "cancel",
			label: loadAllRequest.canceling ? "Canceling" : "Cancel load all",
		};
	}
	if (!page.isTruncated || page.fullyLoaded) {
		return undefined;
	}
	const estimate = estimateLoadAll(page.rows.length, page.isTruncated).message;
	return {
		description: filtered
			? "Filter searches loaded rows only. Load all rows to include any remaining matches."
			: undefined,
		ariaLabel: filtered ? "Load all rows to expand filter results" : "Load all rows",
		busy: false,
		disabled: false,
		kind: "request",
		label: "Load all",
		reason: filtered ? "filter" : "manual",
		title: filtered ? `Filter searches loaded rows only. ${estimate}` : estimate,
	};
}
