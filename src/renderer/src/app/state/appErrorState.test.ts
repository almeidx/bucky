import { describe, expect, it } from "vitest";
import type { NormalizedError } from "../../../../shared/types.js";
import { normalizedProviderError, userActionErrorMessage } from "./appErrorState.js";

function normalized(category: NormalizedError["category"], message = "Provider failed."): NormalizedError {
	return {
		category,
		title: "Provider failed",
		message,
		hint: "Try again.",
	};
}

describe("app error state", () => {
	it("narrows normalized provider errors by category and message shape", () => {
		const networkError: NormalizedError = {
			category: "network",
			title: "Network unavailable",
			message: "Cannot reach S3.",
			hint: "Check the endpoint.",
		};

		expect(normalizedProviderError(networkError)).toBe(networkError);
		expect(normalizedProviderError({ category: "network" })).toBeUndefined();
		expect(normalizedProviderError(new Error("Cannot reach S3."))).toBeUndefined();
		expect(normalizedProviderError(undefined)).toBeUndefined();
	});

	it("normalizes user action error messages", () => {
		expect(userActionErrorMessage(normalized("session-expired", " Session expired. "))).toBe("Session expired.");
		expect(userActionErrorMessage(new Error(" Disk full. "))).toBe("Disk full.");
		expect(userActionErrorMessage(" Permission denied. ")).toBe("Permission denied.");
		expect(userActionErrorMessage({})).toBe("Action failed.");
	});
});
