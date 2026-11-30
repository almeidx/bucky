export async function nextTick(): Promise<void> {
	await new Promise((resolve) => setTimeout(resolve, 0));
}

/** Collects unhandled promise rejections until `stop` is called. */
export function trackUnhandledRejections(): { readonly unhandled: unknown[]; stop: () => void } {
	const unhandled: unknown[] = [];
	const onUnhandled = (reason: unknown): void => {
		unhandled.push(reason);
	};
	process.on("unhandledRejection", onUnhandled);
	return {
		unhandled,
		stop: () => process.off("unhandledRejection", onUnhandled),
	};
}
