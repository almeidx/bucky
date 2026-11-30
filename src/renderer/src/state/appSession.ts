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

/** Registers module state other than a session store to be cleared with the session. */
export function onAppSessionReset(reset: () => void): void {
	resets.push(reset);
}

export function isAppSessionActive(): boolean {
	return active;
}

export function beginAppSession(): void {
	active = true;
}

export function endAppSession(): void {
	active = false;
	clearSessionState();
}

/** Returns to a clean, active session; the state a fresh renderer starts in. */
export function resetAppSession(): void {
	clearSessionState();
	active = true;
}

function clearSessionState(): void {
	for (const reset of resets) {
		reset();
	}
}
