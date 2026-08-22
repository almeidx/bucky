import { vi } from "vitest";

export function mockFn(): () => void {
  return vi.fn<() => void>();
}

export function mockAsyncFn(): () => Promise<void> {
  return vi.fn<() => Promise<void>>(async () => undefined);
}
