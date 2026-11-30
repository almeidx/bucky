/* @vitest-environment happy-dom */
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { ConnectionId } from "../../../shared/types.js";
import {
	requestLifecycleStore,
	resetRequestLifecycle,
	setLoadAllRequest,
	setObjectDetailsRequest,
	setPageListRequest,
	setPreviewRequest,
	usePreviewPending,
} from "./requestLifecycleStore.js";

const connectionId = "connection-1" as ConnectionId;

function seedRequestLifecycle(): void {
	setLoadAllRequest({ canceling: false, loadedCount: 4, requestId: "load-all-1" });
	setObjectDetailsRequest({
		bucket: "example-backups",
		connectionId,
		key: "manifest.json",
		requestId: 1,
		status: "loading",
	});
	setPageListRequest({ canceling: false, kind: "prefetch", requestId: "page-list-1" });
	setPreviewRequest({ canceling: false, key: "logs/app.log", requestId: "preview-1" });
}

describe("requestLifecycleStore", () => {
	it("preserves the current state object for no-op functional updates", () => {
		seedRequestLifecycle();
		const previous = requestLifecycleStore.state;

		setLoadAllRequest((current) => current);
		setObjectDetailsRequest((current) => current);
		setPageListRequest((current) => current);
		setPreviewRequest((current) => current);

		expect(requestLifecycleStore.state).toBe(previous);
	});

	it("updates and resets request lifecycle state", () => {
		seedRequestLifecycle();

		expect(requestLifecycleStore.state).toEqual({
			loadAllRequest: { canceling: false, loadedCount: 4, requestId: "load-all-1" },
			objectDetailsRequest: {
				bucket: "example-backups",
				connectionId: "connection-1",
				key: "manifest.json",
				requestId: 1,
				status: "loading",
			},
			pageListRequest: { canceling: false, kind: "prefetch", requestId: "page-list-1" },
			previewRequest: { canceling: false, key: "logs/app.log", requestId: "preview-1" },
		});

		resetRequestLifecycle();

		expect(requestLifecycleStore.state).toEqual({});
	});

	it("narrows the preview request to the pending flag the inspector renders", () => {
		const pending = renderHook(() => usePreviewPending());

		expect(pending.result.current).toBe(false);

		act(() => {
			setPreviewRequest({ requestId: "preview-1", key: "logs/app.log", canceling: false });
		});

		expect(pending.result.current).toBe(true);

		act(() => {
			setPreviewRequest((current) => (current ? { ...current, canceling: true } : current));
		});

		expect(pending.result.current).toBe(true);
	});
});
