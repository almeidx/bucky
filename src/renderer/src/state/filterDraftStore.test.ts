/* @vitest-environment happy-dom */
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { TabId } from "../../../shared/types.js";
import { clearFilterDraft, getFilterDraftValue, setFilterDraft, useFilterDraftValue } from "./filterDraftStore.js";

const tabId = "tab-1" as TabId;
const secondTabId = "tab-2" as TabId;

describe("filterDraftStore", () => {
	it("returns a draft only for its matching tab, until it is cleared", () => {
		const matching = renderHook(() => useFilterDraftValue(tabId));
		const mismatched = renderHook(() => useFilterDraftValue(secondTabId));

		act(() => {
			setFilterDraft(tabId, "readme");
		});

		expect(matching.result.current).toBe("readme");
		expect(getFilterDraftValue(tabId)).toBe("readme");
		expect(mismatched.result.current).toBeUndefined();
		expect(getFilterDraftValue(secondTabId)).toBeUndefined();

		act(() => {
			clearFilterDraft();
		});

		expect(matching.result.current).toBeUndefined();
	});
});
