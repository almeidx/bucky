export function assertNever(value: never): never {
  throw new Error(`Unhandled dialog content: ${String(value)}`);
}
