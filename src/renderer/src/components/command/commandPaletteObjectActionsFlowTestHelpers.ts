import type { UserEvent } from "@testing-library/user-event";
import { selectManifest } from "../../test/appTestHarness.js";

export async function openCommandPalette(user: UserEvent): Promise<void> {
  await user.keyboard("{Control>}k{/Control}");
}

export async function openCommandPaletteForSelectedManifest(user: UserEvent): Promise<void> {
  await selectManifest(user);
  await openCommandPalette(user);
}
