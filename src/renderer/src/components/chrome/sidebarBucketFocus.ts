export function focusBucketActionsTrigger(): void {
  document.querySelector<HTMLElement>("[data-bucket-actions-trigger]")?.focus();
}

export function focusBucketListFallback(): void {
  const fallback =
    document.querySelector<HTMLElement>("[data-bucket-name][aria-current='page']") ??
    document.querySelector<HTMLElement>("[data-bucket-name]") ??
    document.querySelector<HTMLElement>("[data-bucket-empty-action]") ??
    document.querySelector<HTMLElement>("[data-bucket-actions-trigger]");
  fallback?.focus();
}
