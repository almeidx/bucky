/* @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ObjectRow } from "../../../../../shared/types.js";
import { contextMenuStore } from "../../../state/contextMenuStore.js";
import { setRendererSnapshot } from "../../../state/rendererSnapshotStore.js";
import { connectionId, makeSnapshot, makeState, tabId } from "../../../test/appTestFixtures.js";
import { installMockApi } from "../../../test/appTestRender.js";
import {
	isBlankWorkspaceContextMenuTarget,
	openFolderRowFromAuxClick,
	openWorkspaceContextMenu,
	refreshActivePrefix,
} from "./browserPanelActions.js";

afterEach(async () => {
	// Let listings started by an action settle before the session resets.
	await new Promise((resolve) => setTimeout(resolve, 0));
});

describe("blank workspace context-menu targeting", () => {
	it("accepts only empty list space, not rows, headers, or interactive controls", () => {
		const blank = document.createElement("div");
		const row = document.createElement("tr");
		row.dataset.objectRow = "";
		const rowCell = document.createElement("td");
		row.append(rowCell);
		const header = document.createElement("thead");
		const headerCell = document.createElement("th");
		header.append(headerCell);
		const button = document.createElement("button");
		const outside = document.createElement("div");
		blank.append(row, header, button);

		expect(isBlankWorkspaceContextMenuTarget(blank, blank)).toBe(true);
		expect(isBlankWorkspaceContextMenuTarget(rowCell, blank)).toBe(false);
		expect(isBlankWorkspaceContextMenuTarget(headerCell, blank)).toBe(false);
		expect(isBlankWorkspaceContextMenuTarget(button, blank)).toBe(false);
		expect(isBlankWorkspaceContextMenuTarget(outside, blank)).toBe(false);
		expect(isBlankWorkspaceContextMenuTarget(null)).toBe(false);
	});

	it("opens the workspace menu at the pointer with a captured tab source", () => {
		showTab();
		const preventDefault = vi.fn<() => void>();
		const target = document.createElement("div");

		openWorkspaceContextMenu({ target, currentTarget: target, clientX: 320, clientY: 180, preventDefault });

		expect(preventDefault).toHaveBeenCalledOnce();
		expect(contextMenuStore.state.workspaceContextMenu).toEqual({
			x: 320,
			y: 180,
			source: { tabId, connectionId, bucket: "example-backups", prefix: "docs/" },
		});

		openWorkspaceContextMenu({ target, currentTarget: target, clientX: 0, clientY: 180, preventDefault });

		expect(contextMenuStore.state.workspaceContextMenu).toEqual({
			x: 0,
			y: 180,
			source: expect.objectContaining({ tabId }),
		});
	});

	it("opens a keyboard-invoked workspace menu at a fixed offset", () => {
		showTab();
		const target = document.createElement("div");

		openWorkspaceContextMenu({ target, currentTarget: target, clientX: 0, clientY: 0, preventDefault: () => {} });

		expect(contextMenuStore.state.workspaceContextMenu).toMatchObject({ x: 24, y: 24 });
	});

	it("leaves the native menu alone on rows and without a bucket", () => {
		showTab();
		const preventDefault = vi.fn<() => void>();
		const workspace = document.createElement("div");
		const button = document.createElement("button");
		workspace.append(button);

		openWorkspaceContextMenu({ target: button, currentTarget: workspace, clientX: 5, clientY: 5, preventDefault });
		setRendererSnapshot(makeSnapshot(makeState({ bucket: undefined })));
		openWorkspaceContextMenu({ target: workspace, currentTarget: workspace, clientX: 5, clientY: 5, preventDefault });

		expect(preventDefault).not.toHaveBeenCalled();
		expect(contextMenuStore.state.workspaceContextMenu).toBeUndefined();
	});
});

describe("row and refresh actions", () => {
	it("opens a folder in a new tab only for a middle click on a folder row", async () => {
		const api = showTab();
		const folder: ObjectRow = { id: "prefix:docs/api/", type: "prefix", key: "docs/api/", displayName: "api/" };
		const file: ObjectRow = { id: "object:docs/a.txt", type: "object", key: "docs/a.txt", displayName: "a.txt" };
		const ignored = auxClick(1);
		const primary = auxClick(0);

		openFolderRowFromAuxClick(file, ignored);
		openFolderRowFromAuxClick(folder, primary);

		expect(ignored.preventDefault).not.toHaveBeenCalled();
		expect(primary.preventDefault).not.toHaveBeenCalled();
		expect(api.updateTab).not.toHaveBeenCalled();

		const middle = auxClick(1);
		openFolderRowFromAuxClick(folder, middle);

		expect(middle.preventDefault).toHaveBeenCalledOnce();
		expect(middle.stopPropagation).toHaveBeenCalledOnce();
		await vi.waitFor(() =>
			expect(api.updateTab).toHaveBeenCalledWith(expect.objectContaining({ prefix: "docs/api/" })),
		);
		expect(vi.mocked(api.updateTab).mock.lastCall?.[0].id).not.toBe(tabId);
	});

	it("refreshes the active tab's prefix", async () => {
		const api = showTab();

		refreshActivePrefix();

		await vi.waitFor(() =>
			expect(api.listPrefix).toHaveBeenCalledWith(
				expect.objectContaining({ connectionId, bucket: "example-backups", prefix: "docs/" }),
			),
		);
	});
});

function showTab() {
	const snapshot = makeSnapshot(makeState({ prefix: "docs/", loaded: true }));
	setRendererSnapshot(snapshot);
	return installMockApi(snapshot);
}

function auxClick(button: number) {
	return { button, preventDefault: vi.fn<() => void>(), stopPropagation: vi.fn<() => void>() };
}
