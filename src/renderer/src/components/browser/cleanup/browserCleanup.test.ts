/* @vitest-environment happy-dom */
import { describe, expect, it, onTestFinished } from "vitest";
import type { ConnectionId, HeadObjectDetails, PreviewResult } from "../../../../../shared/types.js";
import {
	beginDirectJumpRequest,
	beginLoadAllRequest,
	beginObjectDetailsRequest,
	beginPageListRequest,
	isCurrentDirectJumpRequest,
	isCurrentLoadAllRequest,
	isCurrentObjectDetailsRequest,
	isCurrentPageListRequest,
	setLoadAllPageRequest,
} from "../../../app/request-guards/requestGuards.js";
import {
	contextMenuStore,
	isBucketContextMenuOpen,
	isContextMenuOpen,
	showBucketContextMenu,
	showContextMenu,
} from "../../../state/contextMenuStore.js";
import { objectDetailsStore, setInspector, setPreview } from "../../../state/objectDetailsStore.js";
import { objectListFocusStore, setFocusedRowId, setSelectionAnchorRowId } from "../../../state/objectListFocusStore.js";
import {
	type ObjectDetailsRequestState,
	requestLifecycleStore,
	setObjectDetailsRequest,
} from "../../../state/requestLifecycleStore.js";
import {
	CLEARED_TAB_DETAIL_STATE,
	readTabDetailState,
	seedTabDetailState,
} from "../../chrome/tabDetailStateTestFixtures.js";
import { bucketMenu, objectMenu } from "../../menus/contextMenuTestFixtures.js";
import { clearBrowserSelection, clearInspectorDetails, clearTabDetailState } from "./browserCleanup.js";

const inspector: HeadObjectDetails = {
	bucket: "example-backups",
	escapedKey: "logs/app.log",
	key: "logs/app.log",
	metadata: {},
	s3Uri: "s3://example-backups/logs/app.log",
};

const preview: PreviewResult = { bytesFetched: 12, kind: "text", text: "ok", title: "logs/app.log" };

function detailsRequest(requestId: number): ObjectDetailsRequestState {
	return {
		requestId,
		connectionId: "connection-1" as ConnectionId,
		bucket: "example-backups",
		key: "logs/app.log",
		status: "loading",
	};
}

describe("object details cleanup", () => {
	it("clears inspector state and invalidates object-detail requests", () => {
		const requestId = beginObjectDetailsRequest();
		setInspector(inspector);
		setObjectDetailsRequest(detailsRequest(requestId));

		clearInspectorDetails();

		expect(isCurrentObjectDetailsRequest(requestId)).toBe(false);
		expect(objectDetailsStore.state.inspector).toBeUndefined();
		expect(requestLifecycleStore.state.objectDetailsRequest).toBeUndefined();
	});
});

describe("browser selection cleanup", () => {
	function seedBrowserSelection() {
		const directJump = beginDirectJumpRequest();
		const pageList = beginPageListRequest("refresh");
		const loadAll = beginLoadAllRequest(1);
		setLoadAllPageRequest(loadAll, "load-all-1", 1);
		const objectDetails = beginObjectDetailsRequest();
		setInspector(inspector);
		setObjectDetailsRequest(detailsRequest(objectDetails));
		setPreview(preview);
		setFocusedRowId("row-1");
		setSelectionAnchorRowId("row-1");
		showContextMenu(objectMenu());
		showBucketContextMenu(bucketMenu());
		return { directJump, loadAll, objectDetails, pageList };
	}

	it("clears browser selection state and invalidates stale requests", () => {
		const requests = seedBrowserSelection();

		clearBrowserSelection();

		expect(objectListFocusStore.state.focusedRowId).toBeUndefined();
		expect(objectListFocusStore.state.navigationRowId).toBeUndefined();
		expect(objectListFocusStore.state.selectionAnchorRowId).toBeUndefined();
		expect(requestLifecycleStore.state.pageListRequest).toBeUndefined();
		expect(requestLifecycleStore.state.loadAllRequest).toBeUndefined();
		expect(requestLifecycleStore.state.objectDetailsRequest).toBeUndefined();
		expect(isCurrentDirectJumpRequest(requests.directJump)).toBe(false);
		expect(isCurrentPageListRequest(requests.pageList)).toBe(false);
		expect(isCurrentLoadAllRequest(requests.loadAll)).toBe(false);
		expect(isCurrentObjectDetailsRequest(requests.objectDetails)).toBe(false);
		expect(objectDetailsStore.state.inspector).toBeUndefined();
		expect(objectDetailsStore.state.preview).toBeUndefined();
		expect(isContextMenuOpen()).toBe(false);
		expect(isBucketContextMenuOpen()).toBe(false);
	});

	it("clears requests first, then details and preview, then focus, then menus", () => {
		seedBrowserSelection();
		const present = () => ({
			pageListRequest: requestLifecycleStore.state.pageListRequest !== undefined,
			loadAllRequest: requestLifecycleStore.state.loadAllRequest !== undefined,
			inspector: objectDetailsStore.state.inspector !== undefined,
			objectDetailsRequest: requestLifecycleStore.state.objectDetailsRequest !== undefined,
			preview: objectDetailsStore.state.preview !== undefined,
			selectionAnchorRowId: objectListFocusStore.state.selectionAnchorRowId !== undefined,
			focusedRowId: objectListFocusStore.state.focusedRowId !== undefined,
			navigationRowId: objectListFocusStore.state.navigationRowId !== undefined,
			contextMenus: isContextMenuOpen() || isBucketContextMenuOpen(),
		});
		let before = present();
		const cleared: string[] = [];
		const record = () => {
			const after = present();
			for (const [name, wasPresent] of Object.entries(before)) {
				if (wasPresent && !after[name as keyof typeof after]) {
					cleared.push(name);
				}
			}
			before = after;
		};
		for (const store of [requestLifecycleStore, objectDetailsStore, objectListFocusStore, contextMenuStore]) {
			const subscription = store.subscribe(record);
			onTestFinished(() => subscription.unsubscribe());
		}

		clearBrowserSelection();

		expect(cleared).toEqual([
			"pageListRequest",
			"loadAllRequest",
			"inspector",
			"objectDetailsRequest",
			"preview",
			"selectionAnchorRowId",
			"focusedRowId",
			"navigationRowId",
			"contextMenus",
		]);
	});
});

describe("clearTabDetailState", () => {
	it("drops the inspected object, the preview, row focus and open menus", () => {
		seedTabDetailState();

		clearTabDetailState();

		expect(readTabDetailState()).toEqual(CLEARED_TAB_DETAIL_STATE);
	});
});
