/** Resolves after pending I/O callbacks and microtasks have run. */
export async function nextTick(): Promise<void> {
	await new Promise<void>((resolve) => setImmediate(resolve));
}
