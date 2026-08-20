import pLimit, { type LimitFunction } from "p-limit";
import { connectionConcurrency } from "../../shared/modelDefaults.js";
import type { ConnectionId } from "../../shared/types.js";

export class ConnectionOperationLimiter {
  private readonly limits = new Map<ConnectionId, LimitFunction>();

  run<T>(connectionId: ConnectionId, fn: () => Promise<T>): Promise<T> {
    return this.limitFor(connectionId)(fn);
  }

  private limitFor(connectionId: ConnectionId): LimitFunction {
    const existing = this.limits.get(connectionId);
    if (existing) {
      return existing;
    }
    const limit = pLimit(connectionConcurrency());
    this.limits.set(connectionId, limit);
    return limit;
  }
}
