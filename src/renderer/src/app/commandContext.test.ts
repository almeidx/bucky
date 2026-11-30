/* @vitest-environment happy-dom */
import { describe, expect, it } from "vitest";
import type { BrowseTabState, ConnectionId, TabId } from "../../../shared/types.js";
import { hasActiveObjectSelection, isObjectContextKeyboardFocus } from "./commandContext.js";

function makeTab(patch: Partial<BrowseTabState> = {}): BrowseTabState {
	return {
		bucket: "example-backups",
		connectionId: "connection-1" as ConnectionId,
		filterText: "",
		id: "tab-1" as TabId,
		loaded: true,
		prefix: "",
		selectedKeys: [],
		...patch,
	};
}

describe("command keyboard focus scopes", () => {
	it("identifies persisted active object selection", () => {
		expect(hasActiveObjectSelection()).toBe(false);
		expect(hasActiveObjectSelection(makeTab())).toBe(false);
		expect(hasActiveObjectSelection(makeTab({ selectedKeys: ["manifest.json"] }))).toBe(true);
		expect(hasActiveObjectSelection(makeTab({ selectedRowIds: ["object:manifest.json"] }))).toBe(true);
	});

	it("scopes object actions to the browser and inspector surfaces", () => {
		const browser = document.createElement("section");
		const inspector = document.createElement("aside");
		const browserButton = document.createElement("button");
		const inspectorButton = document.createElement("button");
		const sidebarButton = document.createElement("button");
		const menuItem = document.createElement("div");
		browser.dataset.objectShortcutScope = "";
		inspector.dataset.objectShortcutScope = "";
		browser.append(browserButton);
		inspector.append(inspectorButton);

		expect(isObjectContextKeyboardFocus(browserButton)).toBe(true);
		expect(isObjectContextKeyboardFocus(inspectorButton)).toBe(true);
		expect(isObjectContextKeyboardFocus(sidebarButton)).toBe(false);
		expect(isObjectContextKeyboardFocus(menuItem)).toBe(false);
		expect(isObjectContextKeyboardFocus(null)).toBe(false);
	});
});
