let objectOperationReturnFocusTarget: HTMLElement | null = null;

export function captureActiveElement(): HTMLElement | null {
  const activeElement = document.activeElement;
  return activeElement instanceof HTMLElement && activeElement !== document.body
    ? activeElement
    : null;
}

export function rememberObjectOperationReturnFocus(target: HTMLElement | null): void {
  objectOperationReturnFocusTarget = target;
}

export function takeObjectOperationReturnFocus(): HTMLElement | null {
  const target = objectOperationReturnFocusTarget;
  objectOperationReturnFocusTarget = null;
  return target?.isConnected ? target : null;
}

export function resetObjectOperationReturnFocus(): void {
  objectOperationReturnFocusTarget = null;
}
