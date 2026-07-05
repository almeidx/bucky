import { screen } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import { vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import { makeSnapshot, makeState } from "../../test/appTestHarness.js";

export async function openActiveConnectionEditor(user: UserEvent): Promise<void> {
  await user.click(await screen.findByRole("button", { name: "Edit active connection" }));
}

export async function saveConnection(user: UserEvent): Promise<void> {
  await user.click(screen.getByLabelText("Save connection"));
}

export function lastUpdateConnectionInput(
  api: BuckyApi,
): Parameters<BuckyApi["updateConnection"]>[0] {
  return vi.mocked(api.updateConnection).mock.calls[0]![0];
}

export function baseConnection(): ReturnType<typeof makeSnapshot>["config"]["connections"][number] {
  return makeSnapshot(makeState()).config.connections[0]!;
}
