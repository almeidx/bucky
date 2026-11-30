/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
	beginLoadAllRequest,
	beginPageListRequest,
	setLoadAllPageRequest,
} from "../../app/request-guards/requestGuards.js";
import type { ObjectPageState } from "../../state/objectPageStore.js";
import { BrowserStatusBar } from "./BrowserStatusBar.js";

describe("BrowserStatusBar", () => {
	it("shows the item count, selection, and listing status of a loaded prefix", () => {
		const bar = renderStatusBar(page({ status: "End of prefix." }));

		expect(bar.visibleItems()).toEqual(["2 items", "No selection", "End of prefix."]);
		expect(bar.announcement()).toBeUndefined();
	});

	it("keeps paging-owned idle status quiet while retaining location context", () => {
		const bar = renderStatusBar(
			page({ continuationMessage: "More rows available.", isTruncated: true, status: "More rows available." }),
			{ selectedRowCount: 1, statusLocation: "AWS · eu-west-1" },
		);

		expect(bar.visibleItems()).toEqual(["2 items", "1 selected", "AWS · eu-west-1"]);
	});

	it("offers to cancel the first load of a prefix", () => {
		beginPageListRequest("refresh");
		renderStatusBar(page({ loading: true, rows: [], status: "Loading prefix." }));

		const cancel = screen.getByRole("button", { name: "Cancel prefix load" });
		expect(cancel).toBeEnabled();
		expect(cancel).toHaveTextContent("Cancel load");
	});

	it("does not present an empty loading location as complete", () => {
		const bar = renderStatusBar(page({ loading: true, rows: [], status: "Loading prefix." }));

		expect(bar.visibleItems()).toEqual(["Loading items", "No selection", "Loading"]);
		expect(bar.announcement()).toBe("Loading prefix.");
	});

	it.each([
		{ isTruncated: false, label: "Complete" },
		{ isTruncated: true, label: "More available" },
	])("announces an empty-list failure the file list shows and marks the listing $label", ({ isTruncated, label }) => {
		const bar = renderStatusBar(
			page({ isTruncated, rows: [], status: "The bucket appears to live in a different region." }),
		);

		expect(bar.visibleItems()).toEqual(["0 items", "No selection", label]);
		expect(bar.announcement()).toBe("The bucket appears to live in a different region.");
	});

	it("announces an in-place refresh without showing it or a cancel button", () => {
		beginPageListRequest("refresh");
		const bar = renderStatusBar(page({ loading: true, status: "Refreshing objects." }));

		expect(bar.visibleItems()).toEqual(["2 items", "No selection"]);
		expect(bar.announcement()).toBe("Refreshing objects.");
		expect(screen.queryByRole("button", { name: "Cancel prefix load" })).not.toBeInTheDocument();
	});

	it("announces load-all progress without repeating it in the visible status", () => {
		setLoadAllPageRequest(beginLoadAllRequest(2), "load-all-1", 2);
		const bar = renderStatusBar(page({ loading: true, status: "Loading all rows (2 loaded)." }));

		expect(bar.visibleItems()).toEqual(["2 items", "No selection"]);
		expect(bar.announcement()).toBe("Loading all rows (2 loaded).");
	});

	it("shows a load-all cancellation failure while the load is still active", () => {
		setLoadAllPageRequest(beginLoadAllRequest(2), "load-all-1", 2);
		const bar = renderStatusBar(page({ loading: true, status: "Cancel load all failed: IPC unavailable." }));

		expect(bar.visibleItems()).toEqual(["2 items", "No selection", "Cancel load all failed: IPC unavailable."]);
		expect(bar.announcement()).toBeUndefined();
	});

	it("hides the summary while navigating to another prefix", () => {
		const bar = renderStatusBar(page({ loading: true, rows: [], status: "Loading prefix.", transition: "navigation" }));

		expect(bar.visibleItems()).toEqual([]);
		expect(bar.announcement()).toBe("Loading prefix.");
	});
});

function renderStatusBar(
	pageState: ObjectPageState,
	{ selectedRowCount = 0, statusLocation }: { selectedRowCount?: number; statusLocation?: string } = {},
) {
	render(<BrowserStatusBar page={pageState} selectedRowCount={selectedRowCount} statusLocation={statusLocation} />);
	const footer = screen.getByRole("contentinfo", { name: "Browser status" });
	return {
		announcement: () => footer.querySelector("output")?.textContent ?? undefined,
		visibleItems: () =>
			Array.from(
				footer.querySelectorAll('[data-slot="item-description"], [data-slot="badge"]'),
				(item) => item.textContent,
			),
	};
}

function page(patch: Partial<ObjectPageState> = {}): ObjectPageState {
	return {
		fullyLoaded: true,
		isTruncated: false,
		loading: false,
		rows: [
			{ displayName: "alpha.txt", id: "object:alpha.txt", key: "alpha.txt", type: "object" },
			{ displayName: "logs/", id: "prefix:logs/", key: "logs/", type: "prefix" },
		],
		status: "Ready.",
		...patch,
	};
}
