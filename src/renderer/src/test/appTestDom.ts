import { screen, waitFor, within } from "@testing-library/react";
import type { userEvent } from "@testing-library/user-event";
import { expect } from "vitest";

export async function runPaletteCommand(
  user: ReturnType<typeof userEvent.setup>,
  label: string,
  query: string,
): Promise<void> {
  await user.keyboard("{Control>}k{/Control}");
  const input = await screen.findByRole("combobox", { name: "Command palette" });
  await user.clear(input);
  await user.type(input, query);
  const results = screen.getByRole("listbox", { name: "Command results" });
  await user.click(within(results).getByRole("option", { name: label }));
  await waitFor(() =>
    expect(screen.queryByRole("combobox", { name: "Command palette" })).not.toBeInTheDocument(),
  );
}

export async function selectManifest(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  const objectList = await screen.findByRole("grid", { name: "Object list" });
  await user.click(within(objectList).getByRole("rowheader", { name: "manifest.json" }));
  await screen.findByRole("heading", { name: "manifest.json" });
}

export async function chooseInspectorAction(
  user: ReturnType<typeof userEvent.setup>,
  name: string,
): Promise<void> {
  screen.getByRole("button", { name: "More object actions" }).focus();
  await user.keyboard("{ArrowDown}");
  await user.click(screen.getByRole("menuitem", { name }));
}

export function expectPreviewOverlay(
  expectedText = '"ok": true',
  expectedTitle = "manifest.json",
): HTMLElement {
  const dialog = screen.getByRole("dialog", { name: expectedTitle });
  const preview = dialog.querySelector(".preview-text");
  expect(preview).toBeInstanceOf(HTMLElement);
  expect(preview).toHaveTextContent(expectedText);
  return dialog;
}

export function getObjectTableScrollElement(element: HTMLElement): HTMLElement {
  const scrollElement = element.closest<HTMLElement>('[data-slot="object-table-scroll"]');
  if (!scrollElement) {
    throw new Error("Object table grid is not inside its scroll container.");
  }
  return scrollElement;
}

export function makeScrollableNearEnd(element: HTMLElement): HTMLElement {
  const scrollElement = getObjectTableScrollElement(element);
  Object.defineProperty(scrollElement, "clientHeight", {
    configurable: true,
    value: 500,
  });
  Object.defineProperty(scrollElement, "scrollHeight", {
    configurable: true,
    value: 900,
  });
  Object.defineProperty(scrollElement, "scrollTop", {
    configurable: true,
    value: 180,
  });
  return scrollElement;
}

export function makeScrollableAwayFromEnd(element: HTMLElement): HTMLElement {
  const scrollElement = getObjectTableScrollElement(element);
  Object.defineProperty(scrollElement, "clientHeight", {
    configurable: true,
    value: 500,
  });
  Object.defineProperty(scrollElement, "scrollHeight", {
    configurable: true,
    value: 1200,
  });
  Object.defineProperty(scrollElement, "scrollTop", {
    configurable: true,
    value: 100,
  });
  return scrollElement;
}
