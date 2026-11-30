/* @vitest-environment happy-dom */
import { describe, expect, it } from "vitest";
import type { ConnectionId, HeadObjectDetails, PreviewResult } from "../../../shared/types.js";
import {
	isBucketContextMenuOpen,
	isContextMenuOpen,
	showBucketContextMenu,
	showContextMenu,
} from "../state/contextMenuStore.js";
import { bucketMenu, objectMenu } from "../state/contextMenuTestFixtures.js";
import { objectDetailsStore, setInspector, setPreview } from "../state/objectDetailsStore.js";
import {
	getFocusedRowId,
	getNavigationRowId,
	getSelectionAnchorRowId,
	setFocusedRowId,
	setSelectionAnchorRowId,
} from "../state/objectListFocusStore.js";
import {
	type ObjectDetailsRequestState,
	requestLifecycleStore,
	setObjectDetailsRequest,
} from "../state/requestLifecycleStore.js";
import { clearBrowserSelection, clearInspectorDetails, clearTabDetailState } from "./browserCleanup.js";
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
} from "./request-guards/requestGuards.js";
import { CLEARED_TAB_DETAIL_STATE, readTabDetailState, seedTabDetailState } from "./tabDetailStateTestFixtures.js";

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

		expect(getFocusedRowId()).toBeUndefined();
		expect(getNavigationRowId()).toBeUndefined();
		expect(getSelectionAnchorRowId()).toBeUndefined();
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
});

describe("clearTabDetailState", () => {
	it("drops the inspected object, the preview, row focus and open menus", () => {
		seedTabDetailState();

		clearTabDetailState();

		expect(readTabDetailState()).toEqual(CLEARED_TAB_DETAIL_STATE);
	});
});
