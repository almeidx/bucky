/* @vitest-environment happy-dom */
import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { BrowseTabState, TabId } from "../../../../../shared/types.js";
import { setRendererSnapshot } from "../../../state/rendererSnapshotStore.js";
import { type PageListRequestState, setPageListRequest } from "../../../state/requestLifecycleStore.js";
import { connectionId, makeSnapshot, makeState } from "../../../test/appTestFixtures.js";
import { useWorkspaceToolbarModel, type WorkspaceToolbarModel } from "./workspaceToolbarModel.js";

const tab: BrowseTabState = {
	bucket: "example-backups",
	connectionId: connectionId,
	filterText: "manifest",
	historyBack: [{ bucket: "example-backups", connectionId: connectionId, prefix: "" }],
	historyForward: [
		{
			bucket: "example-backups",
			connectionId: connectionId,
			prefix: "archive/",
		},
	],
	id: "tab-1" as TabId,
	loaded: true,
	prefix: "logs/",
	selectedKeys: [],
	selectedRowIds: [],
};

/** The toolbar model of a workspace showing `activeTab` with the given panels and page-list request. */
function toolbarModel(input: {
	activeTab?: BrowseTabState;
	inspectorOpen: boolean;
	pageListRequest?: PageListRequestState;
	transferDrawerOpen: boolean;
}): WorkspaceToolbarModel {
	const state = makeState({}, { inspectorOpen: input.inspectorOpen, transferDrawerOpen: input.transferDrawerOpen });
	setRendererSnapshot(
		makeSnapshot({
			...state,
			activeTabId: input.activeTab?.id,
			tabs: input.activeTab ? [input.activeTab] : [],
		}),
	);
	setPageListRequest(input.pageListRequest);
	return renderHook(useWorkspaceToolbarModel).result.current;
}

describe("workspaceToolbarModel", () => {
	it("builds enabled toolbar controls from a loaded active tab", () => {
		expect(
			toolbarModel({
				activeTab: tab,
				inspectorOpen: true,
				transferDrawerOpen: false,
			}),
		).toEqual({
			backButton: {
				ariaLabel: "Back",
				disabled: false,
				tooltip: "Back to bucket root",
			},
			diagnosticsButton: {
				ariaLabel: "Open diagnostics",
				disabled: false,
				tooltip: "Open diagnostics",
			},
			filterText: "manifest",
			forwardButton: {
				ariaLabel: "Forward",
				disabled: false,
				tooltip: "Forward to archive/",
			},
			inspectorButton: {
				ariaLabel: "Hide inspector",
				disabled: false,
				pressed: true,
				tooltip: "Hide inspector",
			},
			newFolderButton: {
				ariaLabel: "New Folder",
				disabled: false,
				tooltip: "New Folder",
			},
			newTextFileButton: {
				ariaLabel: "New Text File",
				disabled: false,
				tooltip: "New Text File",
			},
			pathContextKey: tab.id,
			pathValue: "logs/",
			refreshButton: {
				ariaLabel: "Refresh objects",
				busy: false,
				cancelable: false,
				disabled: false,
				tooltip: "Refresh objects",
			},
			transferButton: {
				ariaLabel: "Show activity",
				disabled: false,
				pressed: false,
				tooltip: "Show activity",
			},
			upButton: {
				ariaLabel: "Up one level",
				disabled: false,
				tooltip: "Up to bucket root",
			},
			uploadButton: {
				ariaLabel: "Upload files or folders",
				disabled: false,
				tooltip: "Upload files or folders",
			},
		});
	});

	it("builds disabled navigation and upload controls without a usable location", () => {
		expect(
			toolbarModel({
				activeTab: { ...tab, bucket: undefined, historyBack: [], historyForward: [], prefix: "" },
				inspectorOpen: false,
				transferDrawerOpen: true,
			}),
		).toMatchObject({
			backButton: { disabled: true, tooltip: "No previous location" },
			newFolderButton: { disabled: true },
			newTextFileButton: { disabled: true },
			filterText: "manifest",
			forwardButton: { disabled: true, tooltip: "No next location" },
			inspectorButton: {
				ariaLabel: "Show inspector",
				pressed: false,
				tooltip: "Show inspector",
			},
			pathValue: "",
			transferButton: {
				ariaLabel: "Hide activity",
				pressed: true,
				tooltip: "Hide activity",
			},
			upButton: {
				ariaLabel: "Up one level",
				disabled: true,
				tooltip: "Choose a bucket first",
			},
			uploadButton: { disabled: true },
		});
	});

	it("identifies cross-bucket history destinations with an S3 location", () => {
		const model = toolbarModel({
			activeTab: {
				...tab,
				historyBack: [
					{
						bucket: "reports",
						connectionId: connectionId,
						prefix: "archive/2025/",
					},
				],
			},
			inspectorOpen: false,
			transferDrawerOpen: false,
		});

		expect(model.backButton.tooltip).toBe("Back to s3://reports/archive/2025/");
	});

	it("disables unusable history and keeps long destinations concise", () => {
		const deepPrefix = `archive/${"segment/".repeat(12)}target/`;
		const longPrefix = `archive/${"segment-".repeat(12)}target/`;
		const model = toolbarModel({
			activeTab: {
				...tab,
				historyBack: [{ bucket: "reports", prefix: longPrefix }],
				historyForward: [
					{
						bucket: "reports",
						connectionId: connectionId,
						prefix: longPrefix,
					},
				],
				prefix: deepPrefix,
			},
			inspectorOpen: false,
			transferDrawerOpen: false,
		});

		expect(model.backButton).toMatchObject({
			disabled: true,
			tooltip: "No previous location",
		});
		expect(model.forwardButton.tooltip).toMatch(/^Forward to s3:\/\/reports\/archive\/.+…/u);
		expect(model.forwardButton.tooltip).toMatch(/segment-target\/$/u);
		expect(model.forwardButton.tooltip.length).toBeLessThanOrEqual(75);
		expect(model.upButton.tooltip).toMatch(/^Up to archive\/.+…/u);
		expect(model.upButton.tooltip).toMatch(/segment\/$/u);
	});

	it("builds empty toolbar values without an active tab", () => {
		expect(
			toolbarModel({
				inspectorOpen: false,
				transferDrawerOpen: false,
			}),
		).toMatchObject({
			backButton: { disabled: true, tooltip: "No previous location" },
			newFolderButton: { disabled: true },
			newTextFileButton: { disabled: true },
			filterText: "",
			forwardButton: { disabled: true, tooltip: "No next location" },
			pathValue: "",
			upButton: {
				ariaLabel: "Up one level",
				disabled: true,
				tooltip: "No location selected",
			},
			uploadButton: { disabled: true },
		});
	});

	it("derives refresh progress from the active page-list request kind", () => {
		expect(
			toolbarModel({
				activeTab: tab,
				inspectorOpen: false,
				pageListRequest: { canceling: false, kind: "refresh", requestId: "prefix-1" },
				transferDrawerOpen: false,
			}).refreshButton,
		).toEqual({
			ariaLabel: "Cancel refresh",
			busy: true,
			cancelable: true,
			disabled: false,
			tooltip: "Cancel refresh",
		});

		expect(
			toolbarModel({
				activeTab: tab,
				inspectorOpen: false,
				pageListRequest: { canceling: true, kind: "refresh", requestId: "prefix-1" },
				transferDrawerOpen: false,
			}).refreshButton,
		).toMatchObject({
			ariaLabel: "Canceling refresh",
			busy: true,
			cancelable: false,
			disabled: true,
			tooltip: "Canceling refresh",
		});

		expect(
			toolbarModel({
				activeTab: tab,
				inspectorOpen: false,
				pageListRequest: {
					allowRefreshSupersession: true,
					canceling: false,
					kind: "refresh",
					requestId: "startup-1",
				},
				transferDrawerOpen: false,
			}).refreshButton,
		).toMatchObject({
			ariaLabel: "Refresh objects",
			busy: true,
			cancelable: false,
			disabled: false,
		});

		expect(
			toolbarModel({
				activeTab: tab,
				inspectorOpen: false,
				pageListRequest: { canceling: false, kind: "prefetch", requestId: "prefetch-2" },
				transferDrawerOpen: false,
			}).refreshButton,
		).toMatchObject({ busy: false, cancelable: false, disabled: false });
	});
});
