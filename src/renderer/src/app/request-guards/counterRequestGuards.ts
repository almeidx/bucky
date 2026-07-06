import type { CurrentRef } from "./requestGuardTypes.js";

export function createCounterRequestGuards(requestRef: CurrentRef<number>) {
  function beginRequest(): number {
    requestRef.current += 1;
    return requestRef.current;
  }

  function invalidateRequest(): void {
    requestRef.current += 1;
  }

  function isCurrentRequest(requestId: number): boolean {
    return requestRef.current === requestId;
  }

  return {
    beginRequest,
    invalidateRequest,
    isCurrentRequest,
  };
}
