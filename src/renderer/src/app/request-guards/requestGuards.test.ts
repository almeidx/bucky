import { afterEach, describe, expect, it } from "vitest";
import { resetAppSession } from "../../state/appSession.js";
import { requestLifecycleStore } from "../../state/requestLifecycleStore.js";
import * as guards from "./requestGuards.js";

describe("requestGuards", () => {
	afterEach(resetAppSession);

	describe("request id sequencing", () => {
		it("exposes purpose-specific request ids from one sequence", () => {
			expect(guards.nextRequestId("preview")).toBe("preview-1");
			expect(guards.nextRequestId("load-all")).toBe("load-all-2");
			expect(guards.nextRequestId("preview")).toBe("preview-3");
		});
	});

	describe("cancellation", () => {
		it("marks page-list requests as canceling and ignores stale finishes", () => {
			const firstPageList = guards.beginPageListRequest("refresh");

			guards.cancelPageListRequest();

			expect(requestLifecycleStore.state.pageListRequest).toMatchObject({
				canceling: true,
				requestId: firstPageList.requestId,
			});

			const secondPageList = guards.beginPageListRequest("prefetch");

			guards.finishPageListRequest(firstPageList);

			expect(requestLifecycleStore.state.pageListRequest).toMatchObject({
				canceling: false,
				requestId: secondPageList.requestId,
			});
		});

		it("marks load-all requests as canceling and ignores stale finishes", () => {
			const firstLoadAll = guards.beginLoadAllRequest(3);

			guards.setLoadAllPageRequest(firstLoadAll, "load-all-1", 3);
			guards.cancelLoadAllRequest();

			expect(requestLifecycleStore.state.loadAllRequest).toEqual({
				canceling: true,
				loadedCount: 3,
				requestId: "load-all-1",
			});

			const secondLoadAll = guards.beginLoadAllRequest(5);

			guards.setLoadAllPageRequest(secondLoadAll, "load-all-2", 5);
			guards.finishLoadAllRequest(firstLoadAll);

			expect(requestLifecycleStore.state.loadAllRequest).toEqual({
				canceling: false,
				loadedCount: 5,
				requestId: "load-all-2",
			});
		});
	});

	describe("invalidation", () => {
		it("invalidates competing requests when direct jumps begin", () => {
			const pageList = guards.beginPageListRequest("refresh");
			const loadAll = guards.beginLoadAllRequest(2);
			const tabActivation = guards.beginTabActivationRequest();
			const objectDetails = guards.beginObjectDetailsRequest();

			expect(guards.isCurrentPageListRequest(pageList)).toBe(true);
			expect(guards.isCurrentLoadAllRequest(loadAll)).toBe(true);
			expect(guards.isCurrentTabActivationRequest(tabActivation)).toBe(true);
			expect(guards.isCurrentObjectDetailsRequest(objectDetails)).toBe(true);

			guards.beginDirectJumpRequest();

			expect(guards.isCurrentPageListRequest(pageList)).toBe(false);
			expect(guards.isCurrentLoadAllRequest(loadAll)).toBe(false);
			expect(guards.isCurrentTabActivationRequest(tabActivation)).toBe(false);
			expect(guards.isCurrentObjectDetailsRequest(objectDetails)).toBe(false);
		});

		it("invalidates load-all and tab-activation work when page-list requests begin", () => {
			const loadAll = guards.beginLoadAllRequest(7);
			const tabActivation = guards.beginTabActivationRequest();

			guards.setLoadAllPageRequest(loadAll, "load-all-1", 7);
			const pageList = guards.beginPageListRequest("refresh");

			expect(guards.isCurrentLoadAllRequest(loadAll)).toBe(false);
			expect(guards.isCurrentTabActivationRequest(tabActivation)).toBe(false);
			expect(requestLifecycleStore.state.loadAllRequest).toBeUndefined();
			expect(requestLifecycleStore.state.pageListRequest).toEqual({
				canceling: false,
				kind: "refresh",
				requestId: pageList.requestId,
			});
		});

		it("preserves only the current page-list request when a refresh is superseded", () => {
			const startupRefresh = guards.beginPageListRequest("refresh", {
				allowRefreshSupersession: true,
			});

			expect(requestLifecycleStore.state.pageListRequest).toEqual({
				allowRefreshSupersession: true,
				canceling: false,
				kind: "refresh",
				requestId: startupRefresh.requestId,
			});

			const prefetch = guards.beginPageListRequest("prefetch");
			guards.finishPageListRequest(startupRefresh);

			expect(requestLifecycleStore.state.pageListRequest).toEqual({
				canceling: false,
				kind: "prefetch",
				requestId: prefetch.requestId,
			});
		});

		it("clears prefetch continuation on page-list invalidation", () => {
			guards.setPrefetchContinuation("token-1");
			expect(guards.isPrefetchContinuationActive("token-1")).toBe(true);

			guards.invalidatePageListRequest();

			expect(guards.isPrefetchContinuationActive("token-1")).toBe(false);
		});
	});

	describe("reset", () => {
		it("invalidates every in-flight request when the app session resets", () => {
			const bucketList = guards.beginBucketListRequest();
			const directJump = guards.beginDirectJumpRequest();
			const objectDetails = guards.beginObjectDetailsRequest();
			const tabActivation = guards.beginTabActivationRequest();
			const pageList = guards.beginPageListRequest("prefetch");
			const loadAll = guards.beginLoadAllRequest(4);

			guards.setPrefetchContinuation("token-1");
			resetAppSession();

			expect(guards.isCurrentBucketListRequest(bucketList)).toBe(false);
			expect(guards.isCurrentDirectJumpRequest(directJump)).toBe(false);
			expect(guards.isCurrentObjectDetailsRequest(objectDetails)).toBe(false);
			expect(guards.isCurrentTabActivationRequest(tabActivation)).toBe(false);
			expect(guards.isCurrentPageListRequest(pageList)).toBe(false);
			expect(guards.isCurrentLoadAllRequest(loadAll)).toBe(false);
			expect(guards.isPrefetchContinuationActive("token-1")).toBe(false);
		});
	});
});
