import type { NormalizedError } from "../../../../shared/types.js";

export function normalizedProviderError(error: unknown): NormalizedError | undefined {
	if (!error || typeof error !== "object") {
		return undefined;
	}
	const candidate = error as Partial<NormalizedError>;
	return typeof candidate.category === "string" && typeof candidate.message === "string"
		? (candidate as NormalizedError)
		: undefined;
}

/** The provider's message for a failed request, else the thrown error's, else `fallback`. */
export function providerErrorMessage(error: unknown, fallback: string): string {
	return normalizedProviderError(error)?.message ?? (error instanceof Error ? error.message : fallback);
}

export function userActionErrorMessage(error: unknown): string {
	const normalizedError = normalizedProviderError(error);
	if (normalizedError?.message.trim()) {
		return normalizedError.message.trim();
	}
	if (error instanceof Error && error.message.trim()) {
		return error.message.trim();
	}
	if (typeof error === "string" && error.trim()) {
		return error.trim();
	}
	return "Action failed.";
}
