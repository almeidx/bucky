import { screen, waitFor, within } from "@testing-library/react";
import type { userEvent } from "@testing-library/user-event";
import { expect } from "vitest";

export async function runPaletteCommand(
  user: ReturnType<typeof userEvent.setup>,
  label: string,
  query: string,
): Promise<void> {
  await user.keyboard("{Control>}k{/Control}");
  const input = await screen.findByRole("textbox", { name: "Command palette" });
  await user.clear(input);
  await user.type(input, query);
  const results = document.querySelector(".palette-results");
  expect(results).toBeInstanceOf(HTMLElement);
  await user.click(within(results as HTMLElement).getByRole("button", { name: label }));
  await waitFor(() =>
    expect(screen.queryByRole("textbox", { name: "Command palette" })).not.toBeInTheDocument(),
  );
}

export async function selectManifest(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  const objectList = await screen.findByRole("grid", { name: "Object list" });
  await user.click(within(objectList).getByRole("rowheader", { name: "manifest.json" }));
  await screen.findByText("s3://example-backups/manifest.json");
}

export function expectPreviewOverlay(expectedText = '"ok": true'): HTMLElement {
  const dialog = screen.getByRole("dialog", { name: "Object preview" });
  const preview = dialog.querySelector(".preview-text");
  expect(preview).toBeInstanceOf(HTMLElement);
  expect(preview).toHaveTextContent(expectedText);
  return dialog;
}

export function makeScrollableNearEnd(element: HTMLElement): void {
  Object.defineProperty(element, "clientHeight", {
    configurable: true,
    value: 500,
  });
  Object.defineProperty(element, "scrollHeight", {
    configurable: true,
    value: 900,
  });
  Object.defineProperty(element, "scrollTop", {
    configurable: true,
    value: 180,
  });
}

export function makeScrollableAwayFromEnd(element: HTMLElement): void {
  Object.defineProperty(element, "clientHeight", {
    configurable: true,
    value: 500,
  });
  Object.defineProperty(element, "scrollHeight", {
    configurable: true,
    value: 1200,
  });
  Object.defineProperty(element, "scrollTop", {
    configurable: true,
    value: 100,
  });
}
