/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { RendererSnapshot } from "../../../../shared/types.js";
import {
  installAppTestHooks,
  makeSnapshot,
  makeState,
  renderWithMockApi,
} from "../../test/appTestHarness.js";
import {
  confirmPinnedRemoval,
  connectionWithMissingPinnedBucket,
  missingPinnedBucketList,
  openPinnedRemovalDialog,
  typePinnedRemovalConfirmation,
} from "./bucketPinnedRemovalFlowTestHelpers.js";

describe("bucket pinned removal stale flow", () => {
  installAppTestHooks();

  it("closes pinned bucket removal as stale when the connection disappears", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const initialState = makeState();
    const missingConnectionSnapshot = {
      ...makeSnapshot(initialState),
      config: {
        ...makeSnapshot(initialState).config,
        connections: [],
      },
    };
    const { api } = await renderWithMockApi({
      appState: initialState,
      config: {
        connections: [connectionWithMissingPinnedBucket(initialState)],
      },
      api: {
        listBuckets: vi.fn(async () => missingPinnedBucketList()),
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();

    const dialog = await openPinnedRemovalDialog(user);
    await typePinnedRemovalConfirmation(user, dialog);
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(missingConnectionSnapshot);
    });

    await confirmPinnedRemoval(user, dialog);

    expect(
      await screen.findByText("Bucket context changed. Open the bucket menu again to continue."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("alertdialog", { name: "Remove Pinned Bucket" })).toBeNull();
    expect(api.updateConnection).not.toHaveBeenCalled();
    expect(api.deleteBucket).not.toHaveBeenCalled();
  });
});
