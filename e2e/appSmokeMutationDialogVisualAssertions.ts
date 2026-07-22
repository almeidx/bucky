import { expect, type Locator } from "@playwright/test";
import { decodePng, summarizePixels } from "./visualPixelStats.js";

export async function expectRenameFileDialogPixels(dialog: Locator): Promise<void> {
  await expect(dialog).toBeVisible();
  const metrics = await dialog.evaluate((element) => {
    const input = element.querySelector("input");
    const summary = element.querySelector(".rename-file-summary");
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
    const ringProbe = document.createElement("span");
    ringProbe.style.color = "var(--ring)";
    element.append(ringProbe);
    const ringColor = getComputedStyle(ringProbe).color;
    ringProbe.remove();
    const wrapperRect = conflictPolicyWrapper.getBoundingClientRect();
    const chevron = conflictPolicyWrapper.querySelector("svg");
    const chevronRect = chevron?.getBoundingClientRect();
    return {
      buttonHeight: renameButton.clientHeight,
      clientHeight: element.clientHeight,
      clientWidth: element.clientWidth,
      conflictPolicyPaddingRight: Number.parseFloat(policyStyle.paddingRight),
      conflictPolicyTextFits: conflictPolicy.scrollWidth <= conflictPolicy.clientWidth + 1,
      conflictPolicyWrapperHeight: conflictPolicyWrapper.clientHeight,
      selectChevronRightGap: chevronRect ? wrapperRect.right - chevronRect.right : 0,
      inputHeight: input.clientHeight,
      inputBorderColor: inputStyle.borderColor,
      inputBoxShadow: inputStyle.boxShadow,
      ringColor,
      scrollWidth: element.scrollWidth,
      summaryScrollWidth: summary.scrollWidth,
      summaryWidth: summary.clientWidth,
    };
  });
  expect(metrics.clientWidth).toBeGreaterThanOrEqual(620);
  expect(metrics.clientHeight).toBeGreaterThanOrEqual(250);
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1);
  expect(metrics.summaryScrollWidth).toBeLessThanOrEqual(metrics.summaryWidth + 1);
  expect(metrics.inputHeight).toBeGreaterThanOrEqual(36);
  expect(metrics.inputBorderColor).toBe(metrics.ringColor);
  expect(metrics.inputBoxShadow).not.toBe("none");
  expect(metrics.conflictPolicyWrapperHeight).toBeGreaterThanOrEqual(36);
  expect(metrics.conflictPolicyPaddingRight).toBeGreaterThanOrEqual(32);
  expect(metrics.conflictPolicyTextFits).toBe(true);
  expect(metrics.selectChevronRightGap).toBeGreaterThanOrEqual(10);
  expect(metrics.selectChevronRightGap).toBeLessThanOrEqual(14);
  expect(metrics.buttonHeight).toBeGreaterThanOrEqual(20);

  const screenshot = await dialog.screenshot({ animations: "disabled" });
  const image = decodePng(screenshot);
  const stats = summarizePixels(image);

  expect(image.width).toBeGreaterThanOrEqual(620);
  expect(image.height).toBeGreaterThanOrEqual(250);
  expect(stats.total).toBeGreaterThan(150_000);
  expect(stats.coarseColors).toBeGreaterThan(12);
  expect(stats.nonWhite / stats.total).toBeGreaterThan(0.02);
}

export async function expectMetadataRewriteDialogPixels(dialog: Locator): Promise<void> {
  await expect(dialog).toBeVisible();
  const metrics = await dialog.evaluate((element) => {
    const inputs = [...element.querySelectorAll("input")];
    const textarea = element.querySelector("textarea");
    const rewriteButton = element.querySelector("button[aria-label='Confirm metadata rewrite']");
    if (!(textarea instanceof HTMLElement) || !(rewriteButton instanceof HTMLElement)) {
      throw new Error("Metadata dialog should expose a textarea and rewrite action.");
    }
    const textareaStyle = getComputedStyle(textarea);
    const ringProbe = document.createElement("span");
    ringProbe.style.color = "var(--ring)";
    element.append(ringProbe);
    const ringColor = getComputedStyle(ringProbe).color;
    ringProbe.remove();
    return {
      buttonHeight: rewriteButton.clientHeight,
      clientHeight: element.clientHeight,
      clientWidth: element.clientWidth,
      inputCount: inputs.length,
      inputHeights: inputs.map((input) => input.clientHeight),
      scrollHeight: element.scrollHeight,
      scrollWidth: element.scrollWidth,
      ringColor,
      textareaBorderColor: textareaStyle.borderColor,
      textareaBoxShadow: textareaStyle.boxShadow,
      textareaHeight: textarea.clientHeight,
      textareaScrollHeight: textarea.scrollHeight,
    };
  });
  expect(metrics.clientWidth).toBeGreaterThanOrEqual(620);
  expect(metrics.clientHeight).toBeGreaterThanOrEqual(380);
  expect(metrics.clientHeight).toBeLessThanOrEqual(520);
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1);
  expect(metrics.scrollHeight).toBeLessThanOrEqual(metrics.clientHeight + 1);
  expect(metrics.inputCount).toBe(4);
  for (const inputHeight of metrics.inputHeights) {
    expect(inputHeight).toBeGreaterThanOrEqual(36);
  }
  expect(metrics.textareaHeight).toBeGreaterThanOrEqual(100);
  expect(metrics.textareaBorderColor).toBe(metrics.ringColor);
  expect(metrics.textareaBoxShadow).not.toBe("none");
  expect(metrics.textareaScrollHeight).toBeLessThanOrEqual(metrics.textareaHeight + 8);
  expect(metrics.buttonHeight).toBeGreaterThanOrEqual(20);

  const screenshot = await dialog.screenshot({ animations: "disabled" });
  const image = decodePng(screenshot);
  const stats = summarizePixels(image);

  expect(image.width).toBeGreaterThanOrEqual(620);
  expect(image.height).toBeGreaterThanOrEqual(380);
  expect(stats.total).toBeGreaterThan(235_000);
  expect(stats.coarseColors).toBeGreaterThan(12);
  expect(stats.nonWhite / stats.total).toBeGreaterThan(0.02);
}
