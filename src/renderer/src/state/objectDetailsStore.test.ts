/* @vitest-environment happy-dom */
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { ConnectionId, PreviewResult, TabId } from "../../../shared/types.js";
import {
	type ObjectPreviewTarget,
	setPreview,
	setPreviewTarget,
	useObjectPreview,
	useObjectPreviewTarget,
} from "./objectDetailsStore.js";

const preview: PreviewResult = {
	bytesFetched: 12,
	kind: "text",
	text: '{"ok":true}',
	title: "manifest.json",
};

const target: ObjectPreviewTarget = {
	key: "manifest.json",
	source: {
		tabId: "tab-1" as TabId,
		connectionId: "connection-1" as ConnectionId,
		bucket: "example-backups",
		prefix: "",
	},
};

describe("objectDetailsStore", () => {
	it("forgets the preview target when the preview is cleared, but not when it is replaced", () => {
		const state = renderHook(() => ({ preview: useObjectPreview(), target: useObjectPreviewTarget() }));

		act(() => {
			setPreviewTarget(target);
			setPreview(preview);
			setPreview((current) => current && { ...current, title: "renamed.json" });
		});

		expect(state.result.current).toEqual({ preview: { ...preview, title: "renamed.json" }, target });

		act(() => setPreview(undefined));

		expect(state.result.current).toEqual({ preview: undefined, target: undefined });
	});
});
