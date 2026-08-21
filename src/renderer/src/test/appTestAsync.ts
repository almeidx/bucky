export async function nextTick(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
}
