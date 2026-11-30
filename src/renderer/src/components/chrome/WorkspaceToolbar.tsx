import { ListFilter, X } from "lucide-react";
import { type ReactElement, useCallback, useLayoutEffect, useRef, useState } from "react";
import type { BrowseTabState } from "../../../../shared/types.js";
import { filterInputRef } from "../../app/focusTargets.js";
import { cn } from "../../lib/utils.js";
import { setFilterDraft, useFilterDraftValue } from "../../state/filterDraftStore.js";
import type { ObjectPageState } from "../../state/objectPageStore.js";
import type { PageListRequestState } from "../../state/requestLifecycleStore.js";
import { PathBar } from "../browser/shell/PathBar.js";
import { Field, FieldGroup, FieldLabel } from "../ui/field.js";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "../ui/input-group.js";
import { WORKSPACE_TOOLBAR_COMPACT_MAX_WIDTH } from "./responsiveBreakpoints.js";
import { useDebouncedFilterText } from "./workspaceToolbarActions.js";
import { WorkspaceToolbarActionsMenu } from "./WorkspaceToolbarActionsMenu.js";
import { WorkspaceToolbarLoadStatus } from "./WorkspaceToolbarLoadStatus.js";
import { buildWorkspaceToolbarModel } from "./workspaceToolbarModel.js";
import { WorkspaceToolbarNavigationControls } from "./WorkspaceToolbarNavigationControls.js";
import { WorkspaceToolbarViewControls } from "./WorkspaceToolbarViewControls.js";

interface WorkspaceToolbarProps {
	activeTab?: BrowseTabState;
	inspectorOpen: boolean;
	page: ObjectPageState;
	pageListRequest?: PageListRequestState;
	transferDrawerOpen: boolean;
}

export function WorkspaceToolbar({
	activeTab,
	inspectorOpen,
	page,
	pageListRequest,
	transferDrawerOpen,
}: WorkspaceToolbarProps): ReactElement {
	const model = buildWorkspaceToolbarModel({
		activeTab,
		inspectorOpen,
		pageListRequest,
		transferDrawerOpen,
	});
	const draftValue = useFilterDraftValue(activeTab?.id);
	const filterText = draftValue ?? model.filterText;
	const { compact, toolbarRef } = useWorkspaceToolbarLayout();
	const persistFilterText = useDebouncedFilterText();

	function clearFilter(): void {
		if (activeTab) {
			setFilterDraft(activeTab.id, "");
		}
		persistFilterText("");
		filterInputRef.current?.focus();
	}

	function changeFilter(value: string): void {
		if (activeTab) {
			setFilterDraft(activeTab.id, value);
		}
		persistFilterText(value);
	}

	return (
		<div
			aria-label="Object browser"
			className={cn(
				"grid min-w-0 items-start gap-2",
				compact
					? "grid-cols-[auto_minmax(0,1fr)_auto]"
					: "grid-cols-[auto_minmax(0,1fr)] xl:grid-cols-[auto_minmax(0,1fr)_minmax(200px,320px)_auto_auto]",
			)}
			data-layout={compact ? "compact" : "wide"}
			ref={toolbarRef}
			role="toolbar"
		>
			<div className="flex shrink-0 items-center gap-2">
				<WorkspaceToolbarNavigationControls model={model} showSecondaryActions={!compact} />
			</div>
			<div className={cn("min-w-0 pr-0.5 xl:pr-0", compact && "col-span-3 row-start-2")}>
				<PathBar contextKey={model.pathContextKey} value={model.pathValue} />
			</div>
			{compact && (
				<div className="col-start-3 row-start-1">
					<WorkspaceToolbarActionsMenu model={model} />
				</div>
			)}
			<div
				className={cn(
					"grid min-w-0 items-center gap-2",
					compact
						? "col-span-3 row-start-3 grid-cols-1 min-[640px]:grid-cols-[minmax(0,1fr)_auto]"
						: "col-span-2 grid-cols-[minmax(0,1fr)_auto_auto] xl:contents",
				)}
			>
				<FieldGroup className="bucket-filter min-w-0">
					<Field>
						<FieldLabel className="sr-only" htmlFor="toolbar-loaded-row-filter">
							Filter loaded rows
						</FieldLabel>
						<InputGroup className="h-8">
							<InputGroupInput
								aria-label="Toolbar filter loaded rows"
								id="toolbar-loaded-row-filter"
								ref={filterInputRef}
								value={filterText}
								onChange={(event) => changeFilter(event.currentTarget.value)}
								placeholder="Filter loaded rows"
							/>
							<InputGroupAddon>
								<ListFilter data-icon="inline-start" />
							</InputGroupAddon>
							{filterText.length > 0 && (
								<InputGroupAddon align="inline-end">
									<InputGroupButton aria-label="Clear loaded rows filter" size="icon-xs" onClick={clearFilter}>
										<X data-icon="inline-start" />
									</InputGroupButton>
								</InputGroupAddon>
							)}
						</InputGroup>
					</Field>
				</FieldGroup>
				<WorkspaceToolbarLoadStatus filterText={filterText} page={page} />
				{!compact && <WorkspaceToolbarViewControls model={model} />}
			</div>
		</div>
	);
}

const WORKSPACE_TOOLBAR_INITIAL_WIDE_QUERY = "(min-width: 1280px)";
const WORKSPACE_TOOLBAR_CONTROL_SELECTOR = "[data-workspace-toolbar-control]";

type WorkspaceToolbarControl =
	| "actions-menu"
	| "inspector"
	| "new-folder"
	| "new-text-file"
	| "refresh"
	| "theme"
	| "transfers"
	| "upload";

function useWorkspaceToolbarLayout(): { compact: boolean; toolbarRef: (element: HTMLDivElement | null) => void } {
	const [toolbar, setToolbar] = useState<HTMLDivElement | null>(null);
	const [compact, setCompact] = useState(matchesCompactToolbar);
	const compactRef = useRef(compact);
	const pendingFocusRef = useRef<WorkspaceToolbarControl | undefined>(undefined);
	const toolbarRef = useCallback((element: HTMLDivElement | null): void => {
		setToolbar(element);
	}, []);

	useLayoutEffect(() => {
		if (!toolbar) {
			return;
		}

		const update = (width: number): void => {
			if (width <= 0) {
				return;
			}
			const nextCompact = width <= WORKSPACE_TOOLBAR_COMPACT_MAX_WIDTH;
			if (nextCompact === compactRef.current) {
				return;
			}
			pendingFocusRef.current = focusedToolbarControl();
			compactRef.current = nextCompact;
			setCompact(nextCompact);
		};
		const updateFromElement = (): void => {
			update(toolbar.getBoundingClientRect().width);
		};

		updateFromElement();
		if (typeof ResizeObserver === "undefined") {
			window.addEventListener("resize", updateFromElement);
			return () => window.removeEventListener("resize", updateFromElement);
		}

		const observer = new ResizeObserver((entries) => {
			const entry = entries.find((item) => item.target === toolbar);
			if (entry) {
				update(entry.contentRect.width);
			}
		});
		observer.observe(toolbar);
		return () => observer.disconnect();
	}, [toolbar]);

	useLayoutEffect(() => {
		const focusedControl = pendingFocusRef.current;
		pendingFocusRef.current = undefined;
		if (!toolbar || !focusedControl) {
			return;
		}

		const preferredControl = compact ? compactFocusTarget(focusedControl) : wideFocusTarget(focusedControl);
		const fallbackControl = compact ? "actions-menu" : "refresh";
		const preferredTarget = toolbarControl(toolbar, preferredControl);
		const fallbackTarget = toolbarControl(toolbar, fallbackControl);
		if (!focusToolbarControl(preferredTarget)) {
			focusToolbarControl(fallbackTarget);
		}
	}, [compact, toolbar]);

	return { compact, toolbarRef };
}

function matchesCompactToolbar(): boolean {
	if (typeof window === "undefined") {
		return false;
	}
	if (typeof window.matchMedia === "function") {
		return !window.matchMedia(WORKSPACE_TOOLBAR_INITIAL_WIDE_QUERY).matches;
	}
	return window.innerWidth < 1280;
}

function focusedToolbarControl(): WorkspaceToolbarControl | undefined {
	const activeElement = document.activeElement;
	if (!(activeElement instanceof HTMLElement)) {
		return undefined;
	}
	const control = activeElement.closest<HTMLElement>(WORKSPACE_TOOLBAR_CONTROL_SELECTOR)?.dataset
		.workspaceToolbarControl;
	return isWorkspaceToolbarControl(control) ? control : undefined;
}

function wideFocusTarget(control: WorkspaceToolbarControl): WorkspaceToolbarControl {
	return control === "actions-menu" ? "refresh" : control;
}

function compactFocusTarget(control: WorkspaceToolbarControl): WorkspaceToolbarControl {
	return control === "refresh" ? "refresh" : "actions-menu";
}

function toolbarControl(toolbar: HTMLElement, control: WorkspaceToolbarControl): HTMLElement | null {
	return toolbar.querySelector<HTMLElement>(`[data-workspace-toolbar-control="${control}"]`);
}

function focusToolbarControl(control: HTMLElement | null): boolean {
	if (!control || (control instanceof HTMLButtonElement && control.disabled)) {
		return false;
	}
	control.focus();
	return document.activeElement === control;
}

function isWorkspaceToolbarControl(value: string | undefined): value is WorkspaceToolbarControl {
	return (
		value === "actions-menu" ||
		value === "inspector" ||
		value === "new-folder" ||
		value === "new-text-file" ||
		value === "refresh" ||
		value === "theme" ||
		value === "transfers" ||
		value === "upload"
	);
}
