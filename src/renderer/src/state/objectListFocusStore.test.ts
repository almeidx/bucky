import { describe, expect, it } from "vitest";
import { getFocusedRowId, getNavigationRowId, setFocusedRowId } from "./objectListFocusStore.js";

describe("objectListFocusStore", () => {
	it("moves the navigation row with the focused row and remembers it once focus leaves the list", () => {
		setFocusedRowId("object:alpha");
		setFocusedRowId((current) => (current === "object:alpha" ? "object:beta" : current));

		expect(getFocusedRowId()).toBe("object:beta");
		expect(getNavigationRowId()).toBe("object:beta");

		setFocusedRowId(undefined);

		expect(getFocusedRowId()).toBeUndefined();
		expect(getNavigationRowId()).toBe("object:beta");
	});
});
