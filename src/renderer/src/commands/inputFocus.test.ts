/* @vitest-environment happy-dom */
import { afterEach, describe, expect, it } from "vitest";
import { filterInputRef, pathInputRef } from "../app/focusTargets.js";
import { focusFilterInput, focusPathInput } from "./inputFocus.js";

describe("input focus commands", () => {
	afterEach(() => {
		pathInputRef.current = null;
		filterInputRef.current = null;
		document.body.replaceChildren();
	});

	it("focuses and selects path and filter inputs when present", () => {
		const pathInput = inputWithValue("s3://example-backups/docs/");
		const filterInput = inputWithValue("readme");
		pathInputRef.current = pathInput;
		filterInputRef.current = filterInput;

		document.body.append(pathInput, filterInput);
		focusPathInput();
		expect(document.activeElement).toBe(pathInput);
		expect(selectedText(pathInput)).toBe("s3://example-backups/docs/");

		focusFilterInput();
		expect(document.activeElement).toBe(filterInput);
		expect(selectedText(filterInput)).toBe("readme");
	});

	it("ignores inputs that are not rendered", () => {
		expect(() => focusPathInput()).not.toThrow();
		expect(() => focusFilterInput()).not.toThrow();
	});
});

function inputWithValue(value: string): HTMLInputElement {
	const input = document.createElement("input");
	input.value = value;
	return input;
}

function selectedText(input: HTMLInputElement): string {
	return input.value.slice(input.selectionStart ?? 0, input.selectionEnd ?? 0);
}
