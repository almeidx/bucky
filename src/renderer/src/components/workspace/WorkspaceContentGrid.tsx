import { type ReactElement, useCallback, useLayoutEffect, useState } from "react";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "#components/ui/resizable";
import { useRendererActiveTab, useRendererInspectorOpen } from "../../state/rendererSnapshotStore.js";
import { InspectorPanel } from "../browser/details/InspectorPanel.js";
import { BrowserPanel } from "../browser/shell/BrowserPanel.js";
import { useBrowserViewModel } from "../browser/shell/useBrowserViewModel.js";

export function WorkspaceContentGrid(): ReactElement {
	const browser = useBrowserViewModel();
	const inspectorOpen = useRendererInspectorOpen();
	const tab = useRendererActiveTab();
	const { containerRef, horizontalInspector } = useWorkspaceInspectorOrientation();
	const inspectorPanel = (
		<InspectorPanel
			bucket={tab?.bucket}
			connectionId={tab?.connectionId}
			inspectorOpen
			selectedRows={browser.selectedRows}
		/>
	);

	return (
		<ResizablePanelGroup
			className="content-grid"
			elementRef={containerRef}
			id="workspace-content"
			orientation={horizontalInspector ? "horizontal" : "vertical"}
		>
			<ResizablePanel className="h-full min-h-0" id="workspace-browser" minSize={horizontalInspector ? "56rem" : "45%"}>
				<BrowserPanel
					activeRowElementId={browser.activeRowElementId}
					canRefreshEmptyState={browser.canRefreshEmptyState}
					emptyState={browser.emptyState}
					emptyRefreshLabel={browser.emptyRefreshLabel}
					navigationRowId={browser.navigationRowId}
					rows={browser.visibleRows}
					selectedRowCount={browser.selectedRows.length}
					selectedRowIds={browser.selectedRowIdSet}
					statusLocation={browser.browserStatusLocation}
					tableSort={browser.tableSort}
				/>
			</ResizablePanel>
			{inspectorOpen ? (
				<>
					<ResizableHandle aria-label="Resize inspector" id="workspace-inspector-handle" withHandle />
					<ResizablePanel
						className="h-full min-h-0"
						defaultSize={horizontalInspector ? "374px" : "36%"}
						groupResizeBehavior="preserve-pixel-size"
						id="workspace-inspector"
						maxSize={horizontalInspector ? "45%" : "48%"}
						minSize={horizontalInspector ? "20rem" : "180px"}
					>
						{inspectorPanel}
					</ResizablePanel>
				</>
			) : null}
		</ResizablePanelGroup>
	);
}

const WORKSPACE_HORIZONTAL_INSPECTOR_MIN_WIDTH = 1272;
const WORKSPACE_HORIZONTAL_INSPECTOR_INITIAL_QUERY = "(min-width: 1528px)";

function useWorkspaceInspectorOrientation(): {
	containerRef: (element: HTMLDivElement | null) => void;
	horizontalInspector: boolean;
} {
	const [container, setContainer] = useState<HTMLDivElement | null>(null);
	const [horizontalInspector, setHorizontalInspector] = useState(matchesHorizontalInspector);
	const containerRef = useCallback((element: HTMLDivElement | null): void => {
		setContainer(element);
	}, []);

	useLayoutEffect(() => {
		if (!container) {
			return;
		}

		const update = (width: number): void => {
			setHorizontalInspector(width >= WORKSPACE_HORIZONTAL_INSPECTOR_MIN_WIDTH);
		};
		const updateFromElement = (): void => {
			update(container.getBoundingClientRect().width);
		};

		updateFromElement();
		if (typeof ResizeObserver === "undefined") {
			window.addEventListener("resize", updateFromElement);
			return () => window.removeEventListener("resize", updateFromElement);
		}

		let animationFrameId: number | undefined;
		const observer = new ResizeObserver((entries) => {
			const entry = entries.find((item) => item.target === container);
			if (entry) {
				if (animationFrameId !== undefined) {
					window.cancelAnimationFrame(animationFrameId);
				}
				animationFrameId = window.requestAnimationFrame(() => {
					animationFrameId = undefined;
					update(entry.contentRect.width);
				});
			}
		});
		observer.observe(container);
		return () => {
			observer.disconnect();
			if (animationFrameId !== undefined) {
				window.cancelAnimationFrame(animationFrameId);
			}
		};
	}, [container]);

	return { containerRef, horizontalInspector };
}

function matchesHorizontalInspector(): boolean {
	if (typeof window === "undefined") {
		return true;
	}
	if (typeof window.matchMedia === "function") {
		return window.matchMedia(WORKSPACE_HORIZONTAL_INSPECTOR_INITIAL_QUERY).matches;
	}
	return window.innerWidth >= 1280;
}
