/* @vitest-environment happy-dom */
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { ObjectRow } from "../../../shared/types.js";
import {
	INITIAL_OBJECT_PAGE_STATE,
	objectPageStore,
	resetObjectPage,
	setObjectPage,
	useObjectPageStatus,
} from "./objectPageStore.js";

const objectRow: ObjectRow = {
	displayName: "alpha.txt",
	id: "object:alpha.txt",
	key: "alpha.txt",
	type: "object",
};

function seedObjectPage(): void {
	setObjectPage({
		rows: [objectRow],
		continuationToken: "next-page",
		fullyLoaded: false,
		isTruncated: true,
		loading: false,
		status: "Loaded prefix.",
	});
}

describe("objectPageStore", () => {
	it("preserves the current state object for no-op functional updates", () => {
		seedObjectPage();
		const previous = objectPageStore.state;

		setObjectPage((current) => current);

		expect(objectPageStore.state).toBe(previous);
	});

	it("updates and resets object page state", () => {
		seedObjectPage();

		expect(objectPageStore.state).toEqual({
			rows: [objectRow],
			continuationToken: "next-page",
			fullyLoaded: false,
			isTruncated: true,
			loading: false,
			status: "Loaded prefix.",
		});

		setObjectPage((current) => ({
			...current,
			loading: true,
			status: "Loading next page.",
		}));

		expect(objectPageStore.state).toMatchObject({
			loading: true,
			status: "Loading next page.",
		});

		resetObjectPage();

		expect(objectPageStore.state).toEqual(INITIAL_OBJECT_PAGE_STATE);
	});

	it("narrows the object page to the status the first-run surface renders", () => {
		const status = renderHook(() => useObjectPageStatus());

		expect(status.result.current).toBe("No prefix loaded.");

		act(() => {
			setObjectPage((current) => ({ ...current, status: "End of prefix." }));
		});

		expect(status.result.current).toBe("End of prefix.");
	});
});
