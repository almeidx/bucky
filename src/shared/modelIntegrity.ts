export function isBucketVersioningVisible(status?: string): boolean {
	const normalized = status?.trim().toLowerCase();
	return normalized === "enabled" || normalized === "suspended";
}
