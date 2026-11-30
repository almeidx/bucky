/* @vitest-environment happy-dom */
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { TabId } from "../../../shared/types.js";
import { clearFilterDraft, filterDraftStore, setFilterDraft, useFilterDraftValue } from "./filterDraftStore.js";

const tabId = "tab-1" as TabId;
const secondTabId = "tab-2" as TabId;

describe("filterDraftStore", () => {
	it("sets and clears a draft for a tab", () => {
		setFilterDraft(tabId, "readme");

		expect(filterDraftStore.state).toEqual({
			draft: { tabId, value: "readme" },
		});

		clearFilterDraft();

		expect(filterDraftStore.state).toEqual({});
	});

	it("returns a draft only for its matching tab", () => {
		const matching = renderHook(() => useFilterDraftValue(tabId));
		const mismatched = renderHook(() => useFilterDraftValue(secondTabId));

		act(() => {
			setFilterDraft(tabId, "readme");
		});

		expect(matching.result.current).toBe("readme");
		expect(mismatched.result.current).toBeUndefined();
	});
});
