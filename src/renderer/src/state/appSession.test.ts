import { afterEach, describe, expect, it } from "vitest";
import {
	beginAppSession,
	endAppSession,
	onAppSessionReset,
	resetAppSession,
	sessionStore,
	withField,
} from "./appSession.js";

const counterStore = sessionStore({ count: 0 }, (store) => ({
	increment(): void {
		store.setState((state) => ({ count: state.count + 1 }));
	},
}));

describe("appSession", () => {
	afterEach(resetAppSession);

	it("returns session stores to their initial state when the session resets", () => {
		counterStore.actions.increment();
		expect(counterStore.state).toEqual({ count: 1 });

		resetAppSession();

		expect(counterStore.state).toEqual({ count: 0 });
	});

	it("clears state and drops later writes once the session has ended", () => {
		counterStore.actions.increment();

		endAppSession();
		counterStore.actions.increment();

		expect(counterStore.state).toEqual({ count: 0 });
	});

	it("accepts writes again when a new session begins", () => {
		endAppSession();
		beginAppSession();

		counterStore.actions.increment();

		expect(counterStore.state).toEqual({ count: 1 });
	});

	it("runs registered resets for module state that is not a store", () => {
		let pending: string | undefined = "request-1";
		onAppSessionReset(() => {
			pending = undefined;
		});

		endAppSession();

		expect(pending).toBeUndefined();
	});

	it("keeps the state object when a field update changes nothing, so subscribers are not notified", () => {
		const state = { count: 1, items: ["a"] };

		expect(withField(state, "count", 1)).toBe(state);
		expect(withField(state, "items", (current) => current)).toBe(state);
		expect(withField(state, "count", (current) => current + 1)).toEqual({ count: 2, items: state.items });
	});
});
