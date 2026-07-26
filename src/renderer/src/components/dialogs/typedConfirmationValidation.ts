export function typedConfirmationErrorMessage(
  value: string,
  expectedValue: string | undefined,
): string | undefined {
  if (!expectedValue) {
    return undefined;
  }
  if (!value) {
    return `Type "${expectedValue}" to confirm.`;
  }
  return value === expectedValue
    ? undefined
    : `Confirmation must exactly match "${expectedValue}".`;
}
