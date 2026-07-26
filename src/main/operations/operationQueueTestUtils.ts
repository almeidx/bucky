import type { OperationQueue } from "./operationQueue.js";

function hasTerminalReport(queue: OperationQueue, id: string): boolean {
  const report = queue.reports.find((item) => item.id === id);
  return Boolean(report && ["succeeded", "failed", "canceled", "skipped"].includes(report.status));
}

export async function waitForReport(queue: OperationQueue, id: string): Promise<void> {
  if (hasTerminalReport(queue, id)) {
    return;
  }
  await new Promise<void>((resolve) => {
    let unsubscribe: () => void = () => undefined;
    const finishWhenTerminal = (): void => {
      if (!hasTerminalReport(queue, id)) {
        return;
      }
      unsubscribe();
      resolve();
    };
    unsubscribe = queue.onChange(finishWhenTerminal);
    finishWhenTerminal();
  });
}

export async function waitForCondition(fn: () => boolean): Promise<void> {
  while (!fn()) {
    await new Promise<void>((resolve) => setImmediate(resolve));
  }
}
