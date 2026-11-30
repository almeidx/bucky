import { describe, expect, it } from "vitest";
import type { NormalizedError } from "../../../shared/types.js";
import { stringOrUndefined } from "../app/connections/connectionEditorInputState.js";
import {
	bucketDiscoveryErrorMessage,
	normalizedProviderError,
	objectDetailsErrorMarksBucketError,
	userActionErrorMessage,
} from "../app/state/appErrorState.js";
import {
	isImportCapabilityWarning,
	isSecretStorageCapabilityWarning,
	isSetupOnlyCapabilityWarning,
} from "../components/chrome/statusWarningModel.js";

function normalized(category: NormalizedError["category"], message = "Provider failed."): NormalizedError {
	return {
		category,
		title: "Provider failed",
		message,
		hint: "Try again.",
	};
}

describe("appHelpers capability warning exports", () => {
	it("identifies import setup warnings from supported source labels", () => {
		expect(isImportCapabilityWarning("AWS CLI import files are unreadable or absent.")).toBe(true);
		expect(isImportCapabilityWarning("rclone import source file unavailable.")).toBe(true);
		expect(isImportCapabilityWarning("Desktop integration fallback active.")).toBe(false);
	});

	it("identifies secret-storage setup warnings", () => {
		expect(isSecretStorageCapabilityWarning("Secure credential storage is unavailable.")).toBe(true);
		expect(isSecretStorageCapabilityWarning("Using disclosed plaintext fallback for secrets.")).toBe(true);
		expect(isSecretStorageCapabilityWarning("AWS CLI import files are unreadable.")).toBe(false);
	});

	it("groups setup-only capability warnings", () => {
		expect(isSetupOnlyCapabilityWarning("AWS CLI import files are unreadable or absent.")).toBe(true);
		expect(isSetupOnlyCapabilityWarning("Secure credential storage is unavailable.")).toBe(true);
		expect(isSetupOnlyCapabilityWarning("Desktop integration fallback active.")).toBe(false);
	});
});

describe("appHelpers error message exports", () => {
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

	it("formats bucket discovery failures", () => {
		expect(
			bucketDiscoveryErrorMessage({
				category: "credentials-unavailable",
				message: "Credentials are missing.",
			}),
		).toBe("Credentials are missing.");
		expect(bucketDiscoveryErrorMessage(new Error("Provider failed."))).toBe("Provider failed.");
		expect(bucketDiscoveryErrorMessage("closed")).toBe("Bucket discovery failed.");
	});

	it("marks provider-wide object detail failures as bucket errors", () => {
		expect(objectDetailsErrorMarksBucketError(normalized("region-mismatch"))).toBe(true);
		expect(objectDetailsErrorMarksBucketError(normalized("signature"))).toBe(true);
		expect(objectDetailsErrorMarksBucketError(normalized("not-found"))).toBe(false);
	});

	it("normalizes user action error messages", () => {
		expect(userActionErrorMessage(normalized("session-expired", " Session expired. "))).toBe("Session expired.");
		expect(userActionErrorMessage(new Error(" Disk full. "))).toBe("Disk full.");
		expect(userActionErrorMessage(" Permission denied. ")).toBe("Permission denied.");
		expect(userActionErrorMessage({})).toBe("Action failed.");
	});
});

describe("appHelpers value normalizer exports", () => {
	it("trims optional strings to undefined when empty", () => {
		expect(stringOrUndefined(" value ")).toBe("value");
		expect(stringOrUndefined(" \n ")).toBeUndefined();
		expect(stringOrUndefined(undefined)).toBeUndefined();
	});
});
