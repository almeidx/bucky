import { screen } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";

export async function chooseSidebarBucketAction(
  user: UserEvent,
  action: "Add manual bucket" | "Refresh buckets",
): Promise<void> {
  (await screen.findByRole("button", { name: "Bucket actions" })).focus();
  await user.keyboard("{ArrowDown}");
  await user.click(await screen.findByRole("menuitem", { name: action }));
}
