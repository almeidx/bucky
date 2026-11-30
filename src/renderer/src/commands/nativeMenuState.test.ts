/* @vitest-environment jsdom */
import { describe, expect, it } from "vitest";
import { makeSnapshot, makeState } from "../test/appTestFixtures.js";
import { buildNativeMenuState, type NativeMenuStateContext } from "./nativeMenu.js";

const snapshot = makeSnapshot(makeState({ loaded: true, prefix: "logs/" }));
const activeConnection = snapshot.config.connections[0]!;
const activeTab = snapshot.state.tabs[0]!;

describe("native menu state", () => {
	it("summarizes the active object workspace and layout", () => {
		const objectScope = document.createElement("section");
		objectScope.dataset.objectShortcutScope = "";
		const button = document.createElement("button");
		objectScope.append(button);

		expect(buildNativeMenuState(context(), button, document)).toEqual({
			ready: true,
			activeConnection: true,
			activeTab: true,
			bucketOpen: true,
			importAvailable: true,
			loadedRowCount: 5,
			selectedRowCount: 2,
			objectContextFocused: true,
			transientSurfaceOpen: false,
			canGoBack: true,
			canGoForward: true,
			canGoUp: true,
			inspectorOpen: true,
			transferDrawerOpen: false,
			diagnosticsOpen: true,
			downloadPending: false,
		});
	});

	it("includes transient DOM surfaces in command suppression", () => {
		const surface = document.createElement("div");
		surface.dataset.slot = "dialog-content";
		surface.dataset.open = "";
		document.body.append(surface);

		expect(buildNativeMenuState(context(), null, document).transientSurfaceOpen).toBe(true);

		surface.remove();
	});

	it("keeps native edit accelerators active for editable controls in the object workspace", () => {
		const objectScope = document.createElement("section");
		objectScope.dataset.objectShortcutScope = "";
		const input = document.createElement("input");
		objectScope.append(input);

		expect(buildNativeMenuState(context(), input, objectScope).objectContextFocused).toBe(false);
	});
});

function context(): NativeMenuStateContext {
	return {
		activeConnection,
		downloadPending: false,
		activeTab: {
			...activeTab,
			prefix: "configs/",
			historyBack: [{ connectionId: activeTab.connectionId, bucket: activeTab.bucket, prefix: "" }],
			historyForward: [{ connectionId: activeTab.connectionId, bucket: activeTab.bucket, prefix: "archive/" }],
		},
		importAvailable: true,
		layout: {
			inspectorOpen: true,
			transferDrawerOpen: false,
			diagnosticsOpen: true,
		},
		loadedRowCount: 5,
		ready: true,
		selectedRowCount: 2,
		transientSurfaceOpen: false,
	};
}
