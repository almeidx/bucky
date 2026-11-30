import type { BuckyApi } from "../../../preload/api.js";

/** The preload bridge. Read at call time so tests can install a fake before the app renders. */
export function buckyApi(): BuckyApi {
	const api = window.bucky;
	if (!api) {
		throw new Error("Missing Bucky preload API.");
	}
	return api;
}
