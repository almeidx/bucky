import { describe, expect, it } from "vitest";
import {
	objectListFocusStore,
	resetObjectListFocus,
	setFocusedRowId,
	setSelectionAnchorRowId,
} from "./objectListFocusStore.js";

function seedObjectListFocus(): void {
	setFocusedRowId("object:alpha");
	setSelectionAnchorRowId("object:alpha");
}

describe("objectListFocusStore", () => {
	it("preserves the current state object for no-op functional updates", () => {
		seedObjectListFocus();
		const previous = objectListFocusStore.state;

		setFocusedRowId((current) => current);
		setSelectionAnchorRowId((current) => current);

		expect(objectListFocusStore.state).toBe(previous);
	});

	it("updates and resets object-list focus state", () => {
		seedObjectListFocus();

		expect(objectListFocusStore.state).toEqual({
			focusedRowId: "object:alpha",
			navigationRowId: "object:alpha",
			selectionAnchorRowId: "object:alpha",
		});

		setFocusedRowId((current) => (current === "object:alpha" ? "object:beta" : current));
		setSelectionAnchorRowId((current) => (current === "object:alpha" ? "object:beta" : current));

		expect(objectListFocusStore.state).toEqual({
			focusedRowId: "object:beta",
			navigationRowId: "object:beta",
			selectionAnchorRowId: "object:beta",
		});

		resetObjectListFocus();

		expect(objectListFocusStore.state).toEqual({});
	});
});
