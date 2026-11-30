import { Store, type StoreActionMap, type StoreActionsFactory } from "@tanstack/react-store";

// One app session spans a mount of the app root. Everything that must not
// outlive it (store contents, request guards, remembered focus targets)
// registers here, so ending or resetting the session cannot miss a module.
const resets: Array<() => void> = [];
let active = true;

/**
 * Creates a store whose contents belong to the app session: it returns to
 * `initial` when the session resets, and writes made through its actions after
 * the session ended are dropped, so late async work cannot repopulate it.
 */
export function sessionStore<T extends object, TActions extends StoreActionMap>(
	initial: T,
	actions: StoreActionsFactory<T, TActions>,
): Store<T, TActions> {
	const store = new Store<T, TActions>(initial as never, ({ get, setState }) =>
		actions({
			get,
			setState(updater) {
				if (active) {
					setState(updater);
				}
			},
		}),
	);
	resets.push(() => store.setState(() => initial));
	return store;
}

export type Update<T> = T | ((current: T) => T);

/**
 * `state` with one field replaced, or `state` itself when the field's value is
 * unchanged: a store that keeps its state object does not notify subscribers.
 */
export function withField<S extends object, K extends keyof S>(state: S, key: K, update: Update<S[K]>): S {
	const value = typeof update === "function" ? (update as (current: S[K]) => S[K])(state[key]) : update;
	return value === state[key] ? state : { ...state, [key]: value };
}

export function onAppSessionReset(reset: () => void): void {
	resets.push(reset);
}

export function beginAppSession(): void {
	active = true;
}

export function endAppSession(): void {
	active = false;
	clearSessionState();
}

export function resetAppSession(): void {
	clearSessionState();
	active = true;
}

function clearSessionState(): void {
	for (const reset of resets) {
		reset();
	}
}
