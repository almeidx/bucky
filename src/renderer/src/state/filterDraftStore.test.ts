/* @vitest-environment happy-dom */
import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { TabId } from "../../../shared/types.js";
import {
  clearFilterDraft,
  filterDraftStore,
  setFilterDraft,
  useFilterDraftValue,
} from "./filterDraftStore.js";

const firstTabId = "tab-1" as TabId;
const secondTabId = "tab-2" as TabId;

describe("filterDraftStore", () => {
  afterEach(() => {
    clearFilterDraft();
  });

  it("sets and clears a draft for a tab", () => {
    setFilterDraft(firstTabId, "readme");

    expect(filterDraftStore.state).toEqual({
      draft: { tabId: firstTabId, value: "readme" },
    });

    clearFilterDraft();

    expect(filterDraftStore.state).toEqual({});
  });

  it("returns a draft only for its matching tab", () => {
    const matching = renderHook(() => useFilterDraftValue(firstTabId));
    const mismatched = renderHook(() => useFilterDraftValue(secondTabId));

    act(() => {
      setFilterDraft(firstTabId, "readme");
    });

    expect(matching.result.current).toBe("readme");
    expect(mismatched.result.current).toBeUndefined();
  });
});
