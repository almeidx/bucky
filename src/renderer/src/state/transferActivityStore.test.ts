/* @vitest-environment happy-dom */
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { dismissWarning, useDismissedWarningKeys } from "./transferActivityStore.js";

describe("transferActivityStore", () => {
	it("keeps the dismissed-warning set when a warning is dismissed twice", () => {
		const keys = renderHook(() => useDismissedWarningKeys());

		act(() => dismissWarning("capability:demo"));
		const dismissed = keys.result.current;
		act(() => dismissWarning("capability:demo"));

		expect([...dismissed]).toEqual(["capability:demo"]);
		expect(keys.result.current).toBe(dismissed);
	});
});
