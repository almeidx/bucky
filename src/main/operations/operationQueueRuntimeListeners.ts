import { warnBestEffort, type WarningLogger } from "../logging/logger.js";

export type OperationQueueChangeListener = () => void;

export class OperationQueueRuntimeListeners {
  private readonly listeners = new Set<OperationQueueChangeListener>();

  constructor(private readonly logger: WarningLogger) {}

  onChange(listener: OperationQueueChangeListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  emit(): void {
    for (const listener of this.listeners) {
      try {
        listener();
      } catch (error) {
        warnBestEffort(this.logger, "Operation queue listener failed", error);
      }
    }
  }
}
