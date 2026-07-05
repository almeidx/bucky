import { screen, waitFor, within } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { expect } from "vitest";

export async function openCommandPaletteWithControlK(user: UserEvent): Promise<HTMLElement> {
  await user.keyboard("{Control>}k{/Control}");
  return screen.findByRole("textbox", { name: "Command palette" });
}

export async function openCommandPaletteWithMetaK(user: UserEvent): Promise<HTMLElement> {
  await user.keyboard("{Meta>}k{/Meta}");
  return screen.findByRole("textbox", { name: "Command palette" });
}

export function commandPaletteResults(): ReturnType<typeof within> {
  const results = document.querySelector(".palette-results");
  expect(results).toBeInstanceOf(HTMLElement);
  return within(results as HTMLElement);
}

export async function expectCommandPaletteClosed(): Promise<void> {
  await waitFor(() =>
    expect(screen.queryByRole("textbox", { name: "Command palette" })).not.toBeInTheDocument(),
  );
}
