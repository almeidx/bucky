/* @vitest-environment happy-dom */
import { describe, expect, it, vi } from "vitest";
import type { BrowseTabState, ConnectionId } from "../../../../shared/types.js";
import {
	type BucketContextMenuState,
	type ContextMenuState,
	contextMenuStore,
	showBucketContextMenu,
	showContextMenu,
} from "../../state/contextMenuStore.js";
import { bucketMenu, objectMenu, openMenuWorkspace } from "../../state/contextMenuTestFixtures.js";
import { getObjectPage, setObjectPage } from "../../state/objectPageStore.js";
import {
	runBucketContextMenuAction,
	runContextMenuAction,
	STALE_BUCKET_CONTEXT_MENU_STATUS,
	STALE_CONTEXT_MENU_STATUS,
} from "./contextMenuActionRunner.js";

type AnyMenu = BucketContextMenuState | ContextMenuState;

interface MenuKindCase {
	isOpen: () => boolean;
	name: string;
	open: () => AnyMenu;
	run: (menu: AnyMenu | undefined, action: (menu: AnyMenu) => void) => void;
	staleStatus: string;
	staleTab: Partial<BrowseTabState>;
}

const menuKinds: MenuKindCase[] = [
	{
		isOpen: () => contextMenuStore.state.contextMenu !== undefined,
		name: "object",
		open() {
			const menu = objectMenu();
			showContextMenu(menu);
			return menu;
		},
		run: (menu, action) => runContextMenuAction(menu as ContextMenuState | undefined, action),
		staleStatus: STALE_CONTEXT_MENU_STATUS,
		staleTab: { prefix: "archive/" },
	},
	{
		isOpen: () => contextMenuStore.state.bucketContextMenu !== undefined,
		name: "bucket",
		open() {
			const menu = bucketMenu();
			showBucketContextMenu(menu);
			return menu;
		},
		run: (menu, action) => runBucketContextMenuAction(menu as BucketContextMenuState | undefined, action),
		staleStatus: STALE_BUCKET_CONTEXT_MENU_STATUS,
		staleTab: { connectionId: "connection-2" as ConnectionId },
	},
];

describe("contextMenuActionRunner", () => {
	it.each(menuKinds)("closes active $name context menus before running actions", (kind) => {
		openMenuWorkspace();
		setObjectPage((page) => ({ ...page, status: "Ready." }));
		const menu = kind.open();
		const openDuringAction: boolean[] = [];
		const action = vi.fn<(menu: AnyMenu) => void>(() => openDuringAction.push(kind.isOpen()));

		kind.run(menu, action);

		expect(action).toHaveBeenCalledWith(menu);
		expect(openDuringAction).toEqual([false]);
		expect(getObjectPage().status).toBe("Ready.");
	});

	it.each(menuKinds)("records stale $name context menus without running actions", (kind) => {
		openMenuWorkspace(kind.staleTab);
		setObjectPage((page) => ({ ...page, loading: true }));
		const menu = kind.open();
		const action = vi.fn<(menu: AnyMenu) => void>();

		kind.run(menu, action);

		expect(kind.isOpen()).toBe(false);
		expect(action).not.toHaveBeenCalled();
		expect(getObjectPage().loading).toBe(true);
		expect(getObjectPage().status).toBe(kind.staleStatus);
	});

	it.each(menuKinds)("does nothing when $name context menus are not open", (kind) => {
		openMenuWorkspace({ connectionId: "connection-2" as ConnectionId, prefix: "archive/" });
		setObjectPage((page) => ({ ...page, status: "Ready." }));
		kind.open();
		const action = vi.fn<(menu: AnyMenu) => void>();

		kind.run(undefined, action);

		expect(kind.isOpen()).toBe(true);
		expect(action).not.toHaveBeenCalled();
		expect(getObjectPage().status).toBe("Ready.");
	});
});
