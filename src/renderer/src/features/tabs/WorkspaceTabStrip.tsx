import { Plus, X } from "lucide-react";
import { type MouseEvent, type ReactElement, useLayoutEffect, useRef, useState } from "react";
import { commandLabel, NO_COMMAND_FACTS } from "../../../../shared/commands.js";
import type { BrowseTabState } from "../../../../shared/types.js";
import { commandAriaKeyShortcuts, commandKeyHint } from "../../app/commandContext.js";
import { ButtonGroup } from "../../components/ui/button-group.js";
import { Button } from "../../components/ui/button.js";
import { ScrollArea } from "../../components/ui/scroll-area.js";
import { Spinner } from "../../components/ui/spinner.js";
import { TabsList, TabsTrigger } from "../../components/ui/tabs.js";
import { Tooltip, TooltipContent, TooltipTrigger } from "../../components/ui/tooltip.js";
import { closeTab, closeTabFromAuxClick, openNewTab, useActivatingTabId, useCreatingNewTab } from "./tabLifecycle.js";

interface WorkspaceTabStripProps {
	activeTab?: BrowseTabState;
	tabs: BrowseTabState[];
}

// Tab triggers register their Base UI composite index through a state update
// that commits after the layout pass that mounted them; focusing a trigger
// before that commit publishes the placeholder index as the roving-tabindex
// highlight and swallows the next arrow-key press. Deferring one microtask
// lands the focus after the index commit but still before paint.
function scheduleTriggerFocusTask(task: () => void): () => void {
	let cancelled = false;
	queueMicrotask(() => {
		if (!cancelled) {
			task();
		}
	});
	return () => {
		cancelled = true;
	};
}

export function WorkspaceTabStrip({ activeTab, tabs }: WorkspaceTabStripProps): ReactElement {
	const activatingTabId = useActivatingTabId();
	const creatingNewTab = useCreatingNewTab();
	const tabItems = buildWorkspaceTabStripModel(tabs);
	const newTabLabel = commandLabel("new-tab", NO_COMMAND_FACTS, "toolbar");
	const newTabShortcut = commandKeyHint("new-tab", navigator.platform);
	const newTabAriaShortcut = commandAriaKeyShortcuts("new-tab", navigator.platform);
	const [pendingCloseTabIds, setPendingCloseTabIds] = useState<ReadonlySet<BrowseTabState["id"]>>(() => new Set());
	const newTabButtonRef = useRef<HTMLButtonElement>(null);
	const previousActiveTabIdRef = useRef(activeTab?.id);
	const initialFocusRestoredRef = useRef(false);
	const previousTabIdsRef = useRef(new Set(tabs.map((tab) => tab.id)));
	const tabTriggerRefs = useRef(new Map<BrowseTabState["id"], HTMLButtonElement>());
	const pendingCloseFocusRef = useRef<{ button: HTMLButtonElement; tabId: BrowseTabState["id"] } | undefined>(
		undefined,
	);

	useLayoutEffect(() => {
		const previousActiveTabId = previousActiveTabIdRef.current;
		previousActiveTabIdRef.current = activeTab?.id;
		if (!previousActiveTabId || tabs.some((tab) => tab.id === previousActiveTabId)) {
			return;
		}
		if (activeTab) {
			tabTriggerRefs.current.get(activeTab.id)?.scrollIntoView({
				block: "nearest",
				inline: "nearest",
			});
		}
	}, [activeTab, tabs]);

	useLayoutEffect(() => {
		if (initialFocusRestoredRef.current || !activeTab) {
			return;
		}
		const hasRestoredSelection = activeTab.selectedKeys.length > 0 || (activeTab.selectedRowIds?.length ?? 0) > 0;
		if (activeTab.loaded || !activeTab.connectionId || !activeTab.bucket || !hasRestoredSelection) {
			initialFocusRestoredRef.current = true;
			return;
		}
		const activeTrigger = tabTriggerRefs.current.get(activeTab.id);
		if (!activeTrigger) {
			return;
		}
		initialFocusRestoredRef.current = true;
		return scheduleTriggerFocusTask(() => {
			if (activeTrigger.isConnected && document.activeElement === document.body) {
				activeTrigger.focus();
			}
		});
	}, [activeTab, tabs]);

	useLayoutEffect(() => {
		const previousTabIds = previousTabIdsRef.current;
		previousTabIdsRef.current = new Set(tabs.map((tab) => tab.id));
		if (!activeTab || previousTabIds.has(activeTab.id)) {
			return;
		}

		const activeTrigger = tabTriggerRefs.current.get(activeTab.id);
		if (!activeTrigger) {
			return;
		}
		activeTrigger.scrollIntoView({ block: "nearest", inline: "nearest" });
		if (activeTab.connectionId || activeTab.bucket) {
			return;
		}
		const focusAndReveal = (): void => {
			if (!activeTrigger.isConnected) {
				return;
			}
			activeTrigger.focus();
			activeTrigger.scrollIntoView({ block: "nearest", inline: "nearest" });
		};

		const cancelFocusTask = scheduleTriggerFocusTask(focusAndReveal);
		const animationFrame = window.requestAnimationFrame(() => {
			focusAndReveal();
		});
		return () => {
			cancelFocusTask();
			window.cancelAnimationFrame(animationFrame);
		};
	}, [activeTab, tabs]);

	useLayoutEffect(() => {
		const pending = pendingCloseFocusRef.current;
		if (!pending || tabs.some((tab) => tab.id === pending.tabId)) {
			return;
		}

		const activeTrigger = activeTab ? tabTriggerRefs.current.get(activeTab.id) : undefined;
		const focusTarget = activeTrigger ?? (tabs.length === 0 ? newTabButtonRef.current : undefined);
		if (!focusTarget) {
			return;
		}

		pendingCloseFocusRef.current = undefined;
		return scheduleTriggerFocusTask(() => {
			if (!focusTarget.isConnected) {
				return;
			}
			if (document.activeElement === pending.button || document.activeElement === document.body) {
				focusTarget.focus();
			}
		});
	}, [activeTab, tabs]);

	function closeTabFromButton(tab: BrowseTabState, event: MouseEvent<HTMLButtonElement>): void {
		if (pendingCloseTabIds.has(tab.id)) {
			return;
		}
		const button = event.currentTarget;
		const restoreFocus = document.activeElement === button;
		if (restoreFocus) {
			pendingCloseFocusRef.current = { button, tabId: tab.id };
		}
		setPendingCloseTabIds((current) => new Set(current).add(tab.id));

		void closeTab(tab).finally(() => {
			setPendingCloseTabIds((current) => {
				const next = new Set(current);
				next.delete(tab.id);
				return next;
			});
			if (!restoreFocus) {
				return;
			}
			window.setTimeout(() => {
				const pending = pendingCloseFocusRef.current;
				if (pending?.tabId === tab.id && button.isConnected) {
					pendingCloseFocusRef.current = undefined;
					if (document.activeElement === button || document.activeElement === document.body) {
						button.focus();
					}
				}
			}, 0);
		});
	}

	return (
		<div className="flex min-w-0 flex-1 items-center gap-1">
			<ScrollArea className="min-w-0 shrink whitespace-nowrap" orientation="horizontal">
				<TabsList activateOnFocus={false} className="min-w-max justify-start" variant="line">
					{tabItems.map(({ accessibleIdentity, label, tab, tooltip }) => {
						const activating = tab.id === activatingTabId;
						const closePending = pendingCloseTabIds.has(tab.id);
						return (
							<ButtonGroup
								aria-label={`${accessibleIdentity} tab controls`}
								className="min-w-[118px] max-w-[220px] flex-none"
								key={tab.id}
								onAuxClick={(event) => closeTabFromAuxClick(tab, event)}
							>
								<Tooltip>
									<TooltipTrigger
										render={
											<TabsTrigger
												aria-busy={activating || undefined}
												aria-label={`Activate tab ${accessibleIdentity}`}
												className="min-w-0 flex-1 overflow-hidden"
												ref={(element) => {
													if (element) {
														tabTriggerRefs.current.set(tab.id, element);
													} else {
														tabTriggerRefs.current.delete(tab.id);
													}
												}}
												value={tab.id}
											/>
										}
									>
										{activating && (
											<Spinner aria-label={`Activating tab ${accessibleIdentity}`} data-icon="inline-start" />
										)}
										<span className="truncate">{label}</span>
									</TooltipTrigger>
									<TooltipContent>{activating ? `Activating ${tooltip}` : tooltip}</TooltipContent>
								</Tooltip>
								<Tooltip>
									<TooltipTrigger
										render={
											<Button
												aria-busy={closePending || undefined}
												aria-label={`${closePending ? "Closing" : "Close"} tab ${accessibleIdentity}`}
												disabled={closePending}
												onClick={(event) => closeTabFromButton(tab, event)}
												size="icon-sm"
												tabIndex={tab.id === activeTab?.id ? 0 : -1}
												type="button"
												variant="ghost"
											/>
										}
									>
										{closePending ? <Spinner data-icon="inline-start" /> : <X data-icon="inline-start" />}
									</TooltipTrigger>
									<TooltipContent>{closePending ? "Closing tab…" : "Close tab"}</TooltipContent>
								</Tooltip>
							</ButtonGroup>
						);
					})}
				</TabsList>
			</ScrollArea>
			<Tooltip>
				<TooltipTrigger
					render={
						<Button
							aria-label={newTabLabel}
							aria-busy={creatingNewTab || undefined}
							aria-description="Creates and activates an empty workspace tab."
							aria-keyshortcuts={newTabAriaShortcut}
							className="flex-none"
							disabled={creatingNewTab}
							onClick={() => void openNewTab()}
							ref={newTabButtonRef}
							size="sm"
							type="button"
							variant="outline"
						/>
					}
				>
					{creatingNewTab ? (
						<Spinner aria-label="Creating new tab" data-icon="inline-start" />
					) : (
						<Plus data-icon="inline-start" />
					)}
					<span className="hidden xl:inline">{creatingNewTab ? "Creating…" : newTabLabel}</span>
				</TooltipTrigger>
				<TooltipContent>{creatingNewTab ? "Creating new tab…" : `${newTabLabel} · ${newTabShortcut}`}</TooltipContent>
			</Tooltip>
		</div>
	);
}

interface WorkspaceTabStripItemModel {
	accessibleIdentity: string;
	label: string;
	location: string;
	tab: BrowseTabState;
	tooltip: string;
}

interface WorkspaceTabStripItemCandidate {
	label: string;
	location: string;
	tab: BrowseTabState;
}

export function buildWorkspaceTabStripModel(tabs: BrowseTabState[]): WorkspaceTabStripItemModel[] {
	const candidates = tabs.map(workspaceTabStripItemCandidate);
	const labels = uniqueLabels(candidates.map((item) => item.label));
	const accessibleIdentities = uniqueLabels(candidates.map((item) => item.location));

	return candidates.map((item, index) => ({
		accessibleIdentity: accessibleIdentities[index]!,
		label: labels[index]!,
		location: item.location,
		tab: item.tab,
		tooltip: item.tab.bucket ? item.location : labels[index]!,
	}));
}

function workspaceTabStripItemCandidate(tab: BrowseTabState): WorkspaceTabStripItemCandidate {
	if (!tab.bucket) {
		return {
			label: "New tab",
			location: "New tab",
			tab,
		};
	}

	const prefixSegment = tab.prefix.split("/").filter(Boolean).at(-1);
	return {
		label: prefixSegment ? `${tab.bucket} / ${prefixSegment}` : tab.bucket,
		location: `s3://${tab.bucket}/${tab.prefix}`,
		tab,
	};
}

function uniqueLabels(labels: string[]): string[] {
	const usedLabels = new Set<string>();

	return labels.map((label) => {
		let candidate = label;
		let ordinal = 2;
		while (usedLabels.has(candidate)) {
			candidate = `${label} (${ordinal})`;
			ordinal += 1;
		}
		usedLabels.add(candidate);
		return candidate;
	});
}
