import { DEFAULT_PRESIGN_SECONDS, MAX_SIGV4_PRESIGN_SECONDS } from "../../../../shared/constants.js";

// TRANSITIONAL(untangle): belongs in objectDetailSubmit.ts, its only production caller. It
// stays at this path because utils/appHelpers.exports.test.ts imports it from here; fold it
// back when that test is removed.
export function boundedPresignExpiry(value: number): number {
	if (!Number.isFinite(value)) {
		return DEFAULT_PRESIGN_SECONDS;
	}
	return Math.max(1, Math.min(Math.floor(value), MAX_SIGV4_PRESIGN_SECONDS));
}
