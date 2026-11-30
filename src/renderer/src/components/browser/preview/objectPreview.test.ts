/* @vitest-environment happy-dom */

import { describe, expect, it, onTestFinished, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import type { BrowseTabState, HeadObjectDetails, NormalizedError, PreviewResult } from "../../../../../shared/types.js";
import { invalidateObjectDetailsRequest } from "../../../app/request-guards/requestGuards.js";
import { resetAppSession } from "../../../state/appSession.js";
import type { DialogSource } from "../../../state/dialogSources.js";
import { objectDetailsStore, setPreview } from "../../../state/objectDetailsStore.js";
import { getObjectPage, type ObjectPageState, setObjectPage } from "../../../state/objectPageStore.js";
import { setRendererSnapshot } from "../../../state/rendererSnapshotStore.js";
import { requestLifecycleStore, setPreviewRequest } from "../../../state/requestLifecycleStore.js";
import { connectionId, makeSnapshot, makeState, tabId } from "../../../test/appTestFixtures.js";
import { installMockApi } from "../../../test/appTestRender.js";
import {
	cancelPreview,
	clearDeletedPreviewState,
	closePreviewOverlay,
	isPreviewOverlayOpen,
	previewObject,
} from "./objectPreview.js";

type Preview = BuckyApi["preview"];

const bucket = "example-backups";
const source: DialogSource = { tabId, connectionId, bucket, prefix: "" };

describe("isPreviewOverlayOpen", () => {
	it("detects preview overlays from preview state, request state, or the rendered overlay", () => {
		expect(isPreviewOverlayOpen()).toBe(false);

		setPreview(textPreview());
		expect(isPreviewOverlayOpen()).toBe(true);
		setPreview(undefined);

		setPreviewRequest({ canceling: false, key: "logs/app.log", requestId: "preview-1" });
		expect(isPreviewOverlayOpen()).toBe(true);
		setPreviewRequest(undefined);

		const overlay = document.createElement("div");
		overlay.setAttribute("data-preview-overlay", "");
		document.body.append(overlay);
		onTestFinished(() => overlay.remove());
		expect(isPreviewOverlayOpen()).toBe(true);
		overlay.remove();

		expect(isPreviewOverlayOpen()).toBe(false);
	});
});

describe("previewObject", () => {
	it("fetches the preview of the loaded object and shows its result", async () => {
		const result = textPreview();
		const fetch = Promise.withResolvers<PreviewResult>();
		const api = installMockApi(undefined, { preview: vi.fn<Preview>(() => fetch.promise) });
		seedBrowser();
		setPreview(textPreview({ title: "earlier.txt" }));

		const done = previewObject("manifest.json");
		const requestId = await startedPreviewRequestId(api);

		expect(api.headObject).toHaveBeenCalledWith(connectionId, bucket, "manifest.json", false);
		expect(api.preview).toHaveBeenCalledWith({ connectionId, bucket, key: "manifest.json", requestId });
		expect(requestId).toMatch(/^preview-/);
		expect(objectDetailsStore.state.preview).toBeUndefined();
		expect(objectDetailsStore.state.previewTarget).toEqual({ key: "manifest.json", source });
		expect(requestLifecycleStore.state.previewRequest).toEqual({ requestId, key: "manifest.json", canceling: false });

		fetch.resolve(result);
		await done;

		expect(objectDetailsStore.state.preview).toBe(result);
		expect(objectDetailsStore.state.previewTarget).toEqual({ key: "manifest.json", source });
		expect(requestLifecycleStore.state.previewRequest).toBeUndefined();
	});

	it("ignores previews without an active object source", async () => {
		const api = installMockApi();
		seedBrowser({ bucket: undefined });

		await previewObject("manifest.json");

		expect(api.headObject).not.toHaveBeenCalled();
		expect(api.preview).not.toHaveBeenCalled();
	});

	it("reports a changed selection when the tab moves during the details preflight", async () => {
		const api = installMockApi(undefined, {
			headObject: vi.fn<BuckyApi["headObject"]>(async () => {
				seedTab({ prefix: "archive/" });
				return manifestDetails();
			}),
		});
		const page = seedBrowser();

		await previewObject("manifest.json");

		expect(api.preview).not.toHaveBeenCalled();
		expect(getObjectPage()).toEqual({
			...page,
			status: "Preview selection changed. Select the object again to preview it.",
		});
	});

	it("keeps preflight misses quiet while the selection is still active", async () => {
		const api = installMockApi(undefined, {
			headObject: vi.fn<BuckyApi["headObject"]>(async () => {
				invalidateObjectDetailsRequest();
				return manifestDetails();
			}),
		});
		const page = seedBrowser();

		await previewObject("manifest.json");

		expect(api.preview).not.toHaveBeenCalled();
		expect(getObjectPage()).toBe(page);
	});

	it.each([
		{
			label: "normalized provider failures",
			error: normalizedError() as unknown,
			message: "The provider denied preview.",
		},
		{
			label: "Error failures",
			error: new Error("Preview pipe failed.") as unknown,
			message: "Preview pipe failed.",
		},
		{ label: "unknown failures", error: "boom" as unknown, message: "Preview failed." },
	])("shows preview failure results from $label", async ({ error, message }) => {
		installMockApi(undefined, {
			preview: vi.fn<Preview>(async () => {
				throw error;
			}),
		});
		seedBrowser();

		await previewObject("manifest.json");

		expect(objectDetailsStore.state.preview).toEqual({
			kind: "error",
			title: "manifest.json",
			bytesFetched: 0,
			message,
		});
		expect(requestLifecycleStore.state.previewRequest).toBeUndefined();
	});

	it("drops the result of a preview superseded by a newer one", async () => {
		const first = Promise.withResolvers<PreviewResult>();
		const second = Promise.withResolvers<PreviewResult>();
		const api = installMockApi(undefined, {
			preview: vi.fn<Preview>().mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise),
		});
		seedBrowser();

		const firstDone = previewObject("manifest.json");
		await startedPreviewRequestId(api);
		const secondDone = previewObject("manifest.json");
		await vi.waitFor(() => expect(api.preview).toHaveBeenCalledTimes(2));
		const secondRequestId = vi.mocked(api.preview).mock.calls[1]![0].requestId;

		first.resolve(textPreview({ text: "superseded" }));
		await firstDone;

		expect(objectDetailsStore.state.preview).toBeUndefined();
		expect(requestLifecycleStore.state.previewRequest).toEqual({
			requestId: secondRequestId,
			key: "manifest.json",
			canceling: false,
		});

		const result = textPreview({ text: "current" });
		second.resolve(result);
		await secondDone;

		expect(objectDetailsStore.state.preview).toBe(result);
		expect(requestLifecycleStore.state.previewRequest).toBeUndefined();
	});

	it.each([
		{ label: "result", settle: (fetch: PromiseWithResolvers<PreviewResult>) => fetch.resolve(textPreview()) },
		{ label: "failure", settle: (fetch: PromiseWithResolvers<PreviewResult>) => fetch.reject(new Error("late")) },
	])("drops a preview $label once its source is no longer the active tab location", async ({ settle }) => {
		const fetch = Promise.withResolvers<PreviewResult>();
		const api = installMockApi(undefined, { preview: vi.fn<Preview>(() => fetch.promise) });
		seedBrowser();

		const done = previewObject("manifest.json");
		await startedPreviewRequestId(api);
		seedTab({ bucket: "archive" });
		settle(fetch);
		await done;

		expect(objectDetailsStore.state.preview).toBeUndefined();
		expect(requestLifecycleStore.state.previewRequest).toBeUndefined();
	});
});

describe("cancelPreview", () => {
	it("cancels the running fetch and shows a canceled result that a late response cannot replace", async () => {
		const fetch = Promise.withResolvers<PreviewResult>();
		const api = installMockApi(undefined, { preview: vi.fn<Preview>(() => fetch.promise) });
		seedBrowser();

		const done = previewObject("manifest.json");
		const requestId = await startedPreviewRequestId(api);
		cancelPreview();

		const canceled = { kind: "error", title: "manifest.json", bytesFetched: 0, message: "Preview canceled." };
		expect(api.cancelPreviewRequest).toHaveBeenCalledWith(requestId);
		expect(requestLifecycleStore.state.previewRequest).toBeUndefined();
		expect(objectDetailsStore.state.preview).toEqual(canceled);

		fetch.resolve(textPreview());
		await done;

		expect(objectDetailsStore.state.preview).toEqual(canceled);
	});

	it("does nothing when no preview is loading", async () => {
		const api = installMockApi();
		seedBrowser();
		await previewObject("manifest.json");
		const shown = objectDetailsStore.state.preview;

		cancelPreview();

		expect(api.cancelPreviewRequest).not.toHaveBeenCalled();
		expect(objectDetailsStore.state.preview).toBe(shown);
	});

	it("reports a failed cancel on the object page", async () => {
		const fetch = Promise.withResolvers<PreviewResult>();
		const api = installMockApi(undefined, {
			cancelPreviewRequest: vi.fn<BuckyApi["cancelPreviewRequest"]>(async () => {
				throw new Error("Preview worker is gone.");
			}),
			preview: vi.fn<Preview>(() => fetch.promise),
		});
		const page = seedBrowser();

		const done = previewObject("manifest.json");
		await startedPreviewRequestId(api);
		cancelPreview();
		fetch.resolve(textPreview());
		await done;

		await vi.waitFor(() =>
			expect(getObjectPage()).toEqual({ ...page, status: "Cancel preview failed: Preview worker is gone." }),
		);
	});

	it("forgets a preview that was loading when the app session reset", async () => {
		const fetch = Promise.withResolvers<PreviewResult>();
		const api = installMockApi(undefined, { preview: vi.fn<Preview>(() => fetch.promise) });
		seedBrowser();

		const done = previewObject("manifest.json");
		await startedPreviewRequestId(api);
		resetAppSession();
		seedBrowser();
		cancelPreview();
		fetch.resolve(textPreview());
		await done;

		expect(api.cancelPreviewRequest).not.toHaveBeenCalled();
		expect(objectDetailsStore.state.preview).toBeUndefined();
	});
});

describe("closePreviewOverlay", () => {
	it("cancels the running fetch and clears the preview for good", async () => {
		const fetch = Promise.withResolvers<PreviewResult>();
		const api = installMockApi(undefined, { preview: vi.fn<Preview>(() => fetch.promise) });
		seedBrowser();

		const done = previewObject("manifest.json");
		const requestId = await startedPreviewRequestId(api);
		closePreviewOverlay();

		expect(api.cancelPreviewRequest).toHaveBeenCalledWith(requestId);
		expect(requestLifecycleStore.state.previewRequest).toBeUndefined();
		expect(objectDetailsStore.state.previewTarget).toBeUndefined();

		fetch.resolve(textPreview());
		await done;

		expect(objectDetailsStore.state.preview).toBeUndefined();
	});

	it("closes a finished preview without canceling anything", async () => {
		const api = installMockApi();
		seedBrowser();
		await previewObject("manifest.json");

		closePreviewOverlay();

		expect(api.cancelPreviewRequest).not.toHaveBeenCalled();
		expect(objectDetailsStore.state.preview).toBeUndefined();
		expect(objectDetailsStore.state.previewTarget).toBeUndefined();
	});
});

describe("clearDeletedPreviewState", () => {
	it("cancels an in-flight preview removed by optimistic delete cleanup", async () => {
		const fetch = Promise.withResolvers<PreviewResult>();
		const api = installMockApi(undefined, { preview: vi.fn<Preview>(() => fetch.promise) });
		seedBrowser();

		const done = previewObject("manifest.json");
		const requestId = await startedPreviewRequestId(api);
		clearDeletedPreviewState(new Set(["manifest.json"]), []);

		expect(requestLifecycleStore.state.previewRequest).toBeUndefined();
		expect(objectDetailsStore.state.previewTarget).toBeUndefined();
		expect(api.cancelPreviewRequest).toHaveBeenCalledWith(requestId);

		fetch.resolve(textPreview());
		await done;
		cancelPreview();

		expect(objectDetailsStore.state.preview).toBeUndefined();
		expect(api.cancelPreviewRequest).toHaveBeenCalledOnce();
	});

	it("clears a completed preview removed by optimistic delete cleanup", async () => {
		installMockApi(undefined, {
			headObject: vi.fn<BuckyApi["headObject"]>(async () => manifestDetails("logs/manifest.json")),
			preview: vi.fn<Preview>(async () => textPreview({ title: "logs/manifest.json", text: "deleted preview" })),
		});
		seedBrowser();
		await previewObject("logs/manifest.json");
		expect(objectDetailsStore.state.preview).toMatchObject({ text: "deleted preview" });
		expect(objectDetailsStore.state.previewTarget).toMatchObject({ key: "logs/manifest.json" });

		clearDeletedPreviewState(new Set(), ["logs/"]);

		expect(objectDetailsStore.state.preview).toBeUndefined();
		expect(objectDetailsStore.state.previewTarget).toBeUndefined();
	});

	it("keeps unrelated preview state", async () => {
		const fetch = Promise.withResolvers<PreviewResult>();
		const api = installMockApi(undefined, {
			headObject: vi.fn<BuckyApi["headObject"]>(async () => manifestDetails("README.md")),
			preview: vi.fn<Preview>(() => fetch.promise),
		});
		seedBrowser();
		const done = previewObject("README.md");
		const requestId = await startedPreviewRequestId(api);
		const currentPreview = textPreview({ title: "README.md", bytesFetched: 12, text: "keep preview" });
		setPreview(currentPreview);

		clearDeletedPreviewState(new Set(["manifest.json"]), ["logs/"]);

		expect(objectDetailsStore.state.preview).toBe(currentPreview);
		expect(objectDetailsStore.state.previewTarget?.key).toBe("README.md");
		expect(requestLifecycleStore.state.previewRequest).toEqual({ requestId, key: "README.md", canceling: false });
		expect(api.cancelPreviewRequest).not.toHaveBeenCalled();

		const result = textPreview({ title: "README.md", text: "still current" });
		fetch.resolve(result);
		await done;

		expect(objectDetailsStore.state.preview).toBe(result);
	});
});

async function startedPreviewRequestId(api: BuckyApi): Promise<string> {
	await vi.waitFor(() => expect(api.preview).toHaveBeenCalled());
	const { requestId } = vi.mocked(api.preview).mock.calls[0]![0];
	if (!requestId) {
		throw new Error("The preview fetch started without a request id.");
	}
	return requestId;
}

function seedTab(patch: Partial<BrowseTabState> = {}): void {
	setRendererSnapshot(makeSnapshot(makeState({ loaded: true, ...patch })));
}

function seedBrowser(tab: Partial<BrowseTabState> = {}): ObjectPageState {
	seedTab(tab);
	const page: ObjectPageState = {
		rows: [],
		isTruncated: false,
		loading: false,
		status: "Ready.",
		fullyLoaded: true,
	};
	setObjectPage(page);
	return page;
}

function manifestDetails(key = "manifest.json"): HeadObjectDetails {
	return { bucket, key, escapedKey: key, s3Uri: `s3://${bucket}/${key}`, metadata: {} };
}

function textPreview(patch: Partial<PreviewResult> = {}): PreviewResult {
	return {
		kind: "text",
		title: "manifest.json",
		bytesFetched: 20,
		text: "preview",
		...patch,
	};
}

function normalizedError(): NormalizedError {
	return {
		category: "access-denied",
		title: "Access denied",
		message: "The provider denied preview.",
		hint: "Check credentials.",
	};
}
