export function focusConnectionControl(control: HTMLElement): void {
  control.focus({ preventScroll: true });
  const focusedControl =
    document.activeElement instanceof HTMLElement ? document.activeElement : control;
  scrollConnectionControlIntoView(focusedControl);
}

export function scrollConnectionControlIntoView(control: HTMLElement): void {
  const viewport = control.closest<HTMLElement>("[data-slot='scroll-area-viewport']");
  if (!viewport) {
    return;
  }

  const target = control.closest<HTMLElement>("[data-slot='field']") ?? control;
  const viewportRect = viewport.getBoundingClientRect();
  const targetRect = target.getBoundingClientRect();
  const scrollPadding = 8;
  const visibleTop = viewportRect.top + scrollPadding;
  const visibleBottom = viewportRect.bottom - scrollPadding;

  if (targetRect.top < visibleTop) {
    viewport.scrollTop += targetRect.top - visibleTop;
  } else if (targetRect.bottom > visibleBottom) {
    viewport.scrollTop += targetRect.bottom - visibleBottom;
  }
}
