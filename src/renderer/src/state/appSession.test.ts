import { afterEach, describe, expect, it } from "vitest";
import {
	beginAppSession,
	endAppSession,
	isAppSessionActive,
	onAppSessionReset,
	resetAppSession,
	sessionStore,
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
		expect(isAppSessionActive()).toBe(true);
	});

	it("clears state and drops later writes once the session has ended", () => {
		counterStore.actions.increment();

		endAppSession();
		counterStore.actions.increment();

		expect(counterStore.state).toEqual({ count: 0 });
		expect(isAppSessionActive()).toBe(false);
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
});
