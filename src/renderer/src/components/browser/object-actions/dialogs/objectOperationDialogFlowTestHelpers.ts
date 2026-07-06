import { userEvent } from "@testing-library/user-event";
import { renderWithMockApi, selectManifest } from "../../../../test/appTestHarness.js";

export async function renderSelectedManifest() {
  const result = await renderWithMockApi();
  const user = userEvent.setup();
  await selectManifest(user);
  return { ...result, user };
}
