import { waitFor } from "@testing-library/react";
import { expect } from "vitest";
import type { AppState, RendererSnapshot } from "../../../../../../shared/types.js";
import { makeSnapshot } from "../../../../test/appTestHarness.js";

export type SnapshotListener = (snapshot: RendererSnapshot) => void;

export async function waitForSnapshotListener(
  current: () => SnapshotListener | undefined,
): Promise<SnapshotListener> {
  await waitFor(() => expect(current()).toBeDefined());
  return current()!;
}

export function selectedRowsSnapshot(
  initialState: AppState,
  selectedKeys: string[],
  selectedRowIds: string[] | undefined,
): RendererSnapshot {
  return makeSnapshot({
    ...initialState,
    tabs: [
      {
        ...initialState.tabs[0]!,
        loaded: true,
        selectedKeys,
        selectedRowIds,
      },
    ],
  });
}
