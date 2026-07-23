import { expect, type Locator } from "@playwright/test";
import { decodePng, summarizePixels } from "./visualPixelStats.js";

export async function expectRenameFileDialogPixels(dialog: Locator): Promise<void> {
  await expect(dialog).toBeVisible();
  const screenshot = await dialog.screenshot({ animations: "disabled" });
  const metrics = await dialog.evaluate((element) => {
    const input = element.querySelector("input");
    const summary = element.querySelector("[role='list']");
    const conflictPolicy = element.querySelector("select");
    const conflictPolicyWrapper = conflictPolicy?.parentElement;
    const renameButton = element.querySelector("button[aria-label='Rename file']");
    if (
      !(input instanceof HTMLElement) ||
      !(summary instanceof HTMLElement) ||
      !(conflictPolicy instanceof HTMLElement) ||
      !(conflictPolicyWrapper instanceof HTMLElement) ||
      !(renameButton instanceof HTMLElement)
    ) {
      throw new Error("Rename dialog should expose summary, input, conflict policy, and action.");
    }
    const policyStyle = getComputedStyle(conflictPolicy);
    const inputStyle = getComputedStyle(input);
    const wrapperRect = conflictPolicyWrapper.getBoundingClientRect();
    const chevron = conflictPolicyWrapper.querySelector("svg");
    const chevronRect = chevron?.getBoundingClientRect();
    return {
      buttonHeight: renameButton.clientHeight,
      clientHeight: element.clientHeight,
      clientWidth: element.clientWidth,
      conflictPolicyPaddingRight: Number.parseFloat(policyStyle.paddingRight),
      conflictPolicyTextFits: conflictPolicy.scrollWidth <= conflictPolicy.clientWidth + 1,
      conflictPolicyWrapperHeight: Math.round(conflictPolicyWrapper.getBoundingClientRect().height),
      selectChevronRightGap: chevronRect ? wrapperRect.right - chevronRect.right : 0,
      inputHeight: Math.round(input.getBoundingClientRect().height),
      inputBorderColor: inputStyle.borderColor,
      inputBoxShadow: inputStyle.boxShadow,
      scrollWidth: element.scrollWidth,
      summaryScrollWidth: summary.scrollWidth,
      summaryWidth: summary.clientWidth,
    };
  });
  expect(metrics.clientWidth).toBeGreaterThanOrEqual(360);
  expect(metrics.clientWidth).toBeLessThanOrEqual(420);
  expect(metrics.clientHeight).toBeGreaterThanOrEqual(250);
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1);
  expect(metrics.summaryScrollWidth).toBeLessThanOrEqual(metrics.summaryWidth + 1);
  expect(metrics.inputHeight).toBeGreaterThanOrEqual(28);
  expect(metrics.inputHeight).toBeLessThanOrEqual(30);
  expect(metrics.inputBorderColor).not.toBe("transparent");
  expect(metrics.inputBorderColor).not.toBe("rgba(0, 0, 0, 0)");
  expect(metrics.inputBoxShadow).not.toBe("none");
  expect(metrics.conflictPolicyWrapperHeight).toBeGreaterThanOrEqual(28);
  expect(metrics.conflictPolicyWrapperHeight).toBeLessThanOrEqual(30);
  expect(metrics.conflictPolicyPaddingRight).toBeGreaterThanOrEqual(24);
  expect(metrics.conflictPolicyPaddingRight).toBeLessThanOrEqual(26);
  expect(metrics.conflictPolicyTextFits).toBe(true);
  expect(metrics.selectChevronRightGap).toBeGreaterThanOrEqual(4);
  expect(metrics.selectChevronRightGap).toBeLessThanOrEqual(8);
  expect(metrics.buttonHeight).toBeGreaterThanOrEqual(20);

  const image = decodePng(screenshot);
  const stats = summarizePixels(image);

  expect(image.width).toBeGreaterThanOrEqual(360);
  expect(image.width).toBeLessThanOrEqual(420);
  expect(image.height).toBeGreaterThanOrEqual(250);
  expect(stats.total).toBeGreaterThan(120_000);
  expect(stats.coarseColors).toBeGreaterThan(12);
  expect(stats.nonWhite / stats.total).toBeGreaterThan(0.02);
}

export async function expectMetadataRewriteDialogPixels(dialog: Locator): Promise<void> {
  await expect(dialog).toBeVisible();
  const screenshot = await dialog.screenshot({ animations: "disabled" });
  const metrics = await dialog.evaluate((element) => {
    const inputs = [...element.querySelectorAll("input")];
    const textarea = element.querySelector("textarea");
    const rewriteButton = element.querySelector("button[aria-label='Confirm metadata rewrite']");
    if (!(textarea instanceof HTMLElement) || !(rewriteButton instanceof HTMLElement)) {
      throw new Error("Metadata dialog should expose a textarea and rewrite action.");
    }
    const textareaStyle = getComputedStyle(textarea);
    return {
      buttonHeight: rewriteButton.clientHeight,
      clientHeight: element.clientHeight,
      clientWidth: element.clientWidth,
      inputCount: inputs.length,
      inputHeights: inputs.map((input) => Math.round(input.getBoundingClientRect().height)),
      scrollHeight: element.scrollHeight,
      scrollWidth: element.scrollWidth,
      textareaBorderColor: textareaStyle.borderColor,
      textareaBoxShadow: textareaStyle.boxShadow,
      textareaHeight: Math.round(textarea.getBoundingClientRect().height),
      textareaScrollHeight: textarea.scrollHeight,
    };
  });
  expect(metrics.clientWidth).toBeGreaterThanOrEqual(360);
  expect(metrics.clientWidth).toBeLessThanOrEqual(420);
  expect(metrics.clientHeight).toBeGreaterThanOrEqual(340);
  expect(metrics.clientHeight).toBeLessThanOrEqual(480);
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1);
  expect(metrics.scrollHeight).toBeLessThanOrEqual(metrics.clientHeight + 1);
  expect(metrics.inputCount).toBe(4);
  for (const inputHeight of metrics.inputHeights) {
    expect(inputHeight).toBeGreaterThanOrEqual(28);
    expect(inputHeight).toBeLessThanOrEqual(30);
  }
  expect(metrics.textareaHeight).toBeGreaterThanOrEqual(64);
  expect(metrics.textareaHeight).toBeLessThanOrEqual(72);
  expect(metrics.textareaBorderColor).not.toBe("transparent");
  expect(metrics.textareaBorderColor).not.toBe("rgba(0, 0, 0, 0)");
  expect(metrics.textareaBoxShadow).not.toBe("none");
  expect(metrics.textareaScrollHeight).toBeLessThanOrEqual(metrics.textareaHeight + 8);
  expect(metrics.buttonHeight).toBeGreaterThanOrEqual(20);

  const image = decodePng(screenshot);
  const stats = summarizePixels(image);

  expect(image.width).toBeGreaterThanOrEqual(360);
  expect(image.width).toBeLessThanOrEqual(420);
  expect(image.height).toBeGreaterThanOrEqual(340);
  expect(stats.total).toBeGreaterThan(130_000);
  expect(stats.coarseColors).toBeGreaterThan(12);
  expect(stats.nonWhite / stats.total).toBeGreaterThan(0.02);
}
