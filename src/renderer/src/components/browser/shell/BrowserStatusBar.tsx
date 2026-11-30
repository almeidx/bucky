import { Fragment, type MouseEvent, type ReactElement } from "react";
import { Badge } from "#components/ui/badge";
import { Button } from "#components/ui/button";
import { Item, ItemActions, ItemContent, ItemDescription } from "#components/ui/item";
import { Separator } from "#components/ui/separator";
import { Spinner } from "#components/ui/spinner";
import { Tooltip, TooltipContent, TooltipTrigger } from "#components/ui/tooltip";
import { isResolvingFieldDirectJumpObjectPage } from "../../../app/direct-jump/directJump.js";
import { objectTableRef } from "../../../app/focusTargets.js";
import { isLoadAllProgressStatus } from "../../../app/load-all/loadAll.js";
import { cancelPageListRequest, prefetchNextPage } from "../../../app/prefixes/prefixListing.js";
import { formatSelectionCount, pluralize } from "../../../formatters/countFormatters.js";
import type { ObjectPageState } from "../../../state/objectPageStore.js";
import {
	type LoadAllRequestState,
	type PageListRequestState,
	useLoadAllRequest,
	usePageListRequest,
} from "../../../state/requestLifecycleStore.js";

interface BrowserStatusBarProps {
	page: ObjectPageState;
	selectedRowCount: number;
	statusLocation?: string;
}

export function BrowserStatusBar({ page, selectedRowCount, statusLocation }: BrowserStatusBarProps): ReactElement {
	const loadAllRequest = useLoadAllRequest();
	const pageListRequest = usePageListRequest();
	const statusBar = buildBrowserStatusBarModel({
		loadAllRequest,
		page,
		pageListRequest,
		selectedRowCount,
		statusLocation,
	});
	const loadingMore = pageListRequest?.kind === "prefetch";
	const continuationFailed = page.continuationStatus === "failed" && !pageListRequest;
	const continuationMessage = loadingMore
		? "Loading more objects"
		: continuationFailed
			? (page.continuationMessage ?? "Couldn't load more objects.")
			: undefined;
	return (
		<footer aria-label="Browser status" className="statusbar">
			{statusBar.announcement && (
				<output aria-atomic="true" aria-live="polite" className="sr-only">
					{statusBar.announcement}
				</output>
			)}
			<Separator />
			<Item className="statusbar-content min-w-0 flex-nowrap" size="xs">
				<ItemContent className="statusbar-group min-w-0 flex-row items-center">
					{statusBar.summaryItems.map((item, index) => (
						<Fragment key={item.key}>
							{index > 0 && <Separator orientation="vertical" />}
							{item.key === "selection" ? (
								<Badge aria-atomic="true" aria-live="polite" variant={selectedRowCount > 0 ? "secondary" : "outline"}>
									{item.label}
								</Badge>
							) : item.key === "status" ? (
								<Tooltip>
									<TooltipTrigger
										data-slot="item-description"
										render={<ItemDescription aria-atomic="true" aria-live="polite" className="min-w-0 truncate" />}
									>
										{item.label}
									</TooltipTrigger>
									<TooltipContent>{item.label}</TooltipContent>
								</Tooltip>
							) : (
								<ItemDescription
									aria-atomic={item.key === "status" ? "true" : undefined}
									aria-live={item.key === "status" ? "polite" : undefined}
									className="min-w-0 truncate"
								>
									{item.label}
								</ItemDescription>
							)}
						</Fragment>
					))}
					{continuationMessage && (
						<>
							{statusBar.summaryItems.length > 0 && <Separator orientation="vertical" />}
							<ItemDescription
								aria-atomic="true"
								aria-live="polite"
								className="flex min-w-0 items-center gap-1"
								data-object-table-continuation=""
							>
								{loadingMore && <Spinner aria-hidden="true" />}
								<span className="min-w-0 truncate">{continuationMessage}</span>
							</ItemDescription>
						</>
					)}
				</ItemContent>
				{(continuationFailed || statusBar.pageListCancelButton) && (
					<ItemActions className="shrink-0">
						{continuationFailed && (
							<Button
								aria-label="Retry loading more objects"
								onClick={(event) => activateStatusAction(event, () => void prefetchNextPage())}
								size="xs"
								type="button"
								variant="outline"
							>
								Retry
							</Button>
						)}
						{statusBar.pageListCancelButton && (
							<Button
								aria-label={statusBar.pageListCancelButton.ariaLabel}
								disabled={statusBar.pageListCancelButton.disabled}
								onClick={(event) => activateStatusAction(event, cancelPageListRequest)}
								size="xs"
								type="button"
								variant="outline"
							>
								{statusBar.pageListCancelButton.disabled && <Spinner aria-hidden="true" data-icon="inline-start" />}
								{statusBar.pageListCancelButton.label}
							</Button>
						)}
					</ItemActions>
				)}
				<ItemContent className="statusbar-context min-w-0 flex-none flex-row items-center justify-end">
					{statusBar.contextItems.map((item, index) => (
						<Fragment key={item.key}>
							{index > 0 && <Separator orientation="vertical" />}
							{item.key === "location" ? (
								<ItemDescription className="min-w-0 truncate">{item.label}</ItemDescription>
							) : (
								<Badge variant="outline">{item.label}</Badge>
							)}
						</Fragment>
					))}
				</ItemContent>
			</Item>
		</footer>
	);
}

/** Runs a status-bar action; a keyboard activation hands focus back to the grid, since the button may disappear. */
function activateStatusAction(event: MouseEvent<HTMLButtonElement>, action: () => void): void {
	action();
	if (event.detail === 0) {
		objectTableRef.current?.querySelector<HTMLElement>("[role='grid']")?.focus({ preventScroll: true });
	}
}

interface BrowserStatusBarModel {
	announcement?: string;
	contextItems: BrowserStatusBarTextItem[];
	pageListCancelButton?: BrowserStatusBarButtonModel;
	summaryItems: BrowserStatusBarTextItem[];
}

interface BrowserStatusBarButtonModel {
	ariaLabel: string;
	disabled: boolean;
	label: string;
}

interface BrowserStatusBarTextItem {
	key: string;
	label: string;
}

interface BrowserStatusBarModelOptions {
	loadAllRequest?: LoadAllRequestState;
	page: Pick<
		ObjectPageState,
		"continuationMessage" | "directJumpFeedback" | "isTruncated" | "loading" | "rows" | "status" | "transition"
	>;
	pageListRequest?: PageListRequestState;
	selectedRowCount: number;
	statusLocation?: string;
}

export function buildBrowserStatusBarModel({
	loadAllRequest,
	page,
	pageListRequest,
	selectedRowCount,
	statusLocation,
}: BrowserStatusBarModelOptions): BrowserStatusBarModel {
	const resolvingDirectJump = isResolvingFieldDirectJumpObjectPage(page);
	const loadingWithoutRows = page.loading && page.rows.length === 0 && !resolvingDirectJump;
	const navigating = page.loading && page.transition === "navigation";
	const refreshingExistingRows = pageListRequest?.kind === "refresh" && page.rows.length > 0;
	const prefetching = pageListRequest?.kind === "prefetch";
	const continuationActive = prefetching || page.status === page.continuationMessage;
	const activeLoadAllProgress = Boolean(loadAllRequest && isLoadAllProgressStatus(page.status));
	return {
		announcement: page.rows.length === 0 || refreshingExistingRows || activeLoadAllProgress ? page.status : undefined,
		contextItems: [
			...(page.rows.length === 0 && !refreshingExistingRows && !resolvingDirectJump && !navigating
				? [
						{
							key: "truncation",
							label: page.loading ? "Loading" : page.isTruncated ? "More available" : "Complete",
						},
					]
				: []),
			...(statusLocation ? [{ key: "location", label: statusLocation }] : []),
		],
		pageListCancelButton:
			pageListRequest && pageListRequest.kind !== "prefetch" && !refreshingExistingRows
				? {
						ariaLabel: "Cancel prefix load",
						disabled: pageListRequest.canceling,
						label: pageListRequest.canceling ? "Canceling" : "Cancel load",
					}
				: undefined,
		summaryItems: navigating
			? []
			: [
					{
						key: "items",
						label: loadingWithoutRows ? "Loading items" : pluralize(page.rows.length, "item"),
					},
					{ key: "selection", label: formatSelectionCount(selectedRowCount) },
					...(page.rows.length === 0 ||
					refreshingExistingRows ||
					continuationActive ||
					activeLoadAllProgress ||
					resolvingDirectJump
						? []
						: [{ key: "status", label: page.status }]),
				],
	};
}
