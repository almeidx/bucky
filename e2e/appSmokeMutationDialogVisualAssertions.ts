import { expect, type Locator } from "@playwright/test";

export async function expectRenameFileDialogLayout(dialog: Locator): Promise<void> {
  await expect(dialog).toBeVisible();
  const metrics = await dialog.evaluate((element) => {
    const summary = element.querySelector("[role='list']");
    const conflictPolicy = element.querySelector(
      "[aria-labelledby='single-object-rename-conflict-policy-label']",
    );
    if (!(summary instanceof HTMLElement) || !(conflictPolicy instanceof HTMLElement)) {
      throw new Error("Rename dialog should expose summary, input, conflict policy, and action.");
    }
    return {
      clientWidth: element.clientWidth,
      conflictPolicyScrollWidth: conflictPolicy.scrollWidth,
      conflictPolicyWidth: conflictPolicy.clientWidth,
      scrollWidth: element.scrollWidth,
      summaryScrollWidth: summary.scrollWidth,
      summaryWidth: summary.clientWidth,
    };
  });
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1);
  expect(metrics.summaryScrollWidth).toBeLessThanOrEqual(metrics.summaryWidth + 1);
  expect(metrics.conflictPolicyScrollWidth).toBeLessThanOrEqual(metrics.conflictPolicyWidth + 1);
}

export async function expectMetadataRewriteDialogLayout(dialog: Locator): Promise<void> {
  await expect(dialog).toBeVisible();
  const metrics = await dialog.evaluate((element) => {
    const textarea = element.querySelector("textarea");
    if (!(textarea instanceof HTMLElement)) {
      throw new Error("Metadata dialog should expose a textarea and rewrite action.");
    }
    return {
      clientHeight: element.clientHeight,
      clientWidth: element.clientWidth,
      inputCount: element.querySelectorAll("input").length,
      scrollHeight: element.scrollHeight,
      scrollWidth: element.scrollWidth,
      textareaHeight: Math.round(textarea.getBoundingClientRect().height),
      textareaScrollHeight: textarea.scrollHeight,
    };
  });
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1);
  expect(metrics.scrollHeight).toBeLessThanOrEqual(metrics.clientHeight + 1);
  expect(metrics.inputCount).toBe(4);
  // Two metadata lines were typed in; the textarea must grow to hold them.
  expect(metrics.textareaScrollHeight).toBeLessThanOrEqual(metrics.textareaHeight + 8);
}
