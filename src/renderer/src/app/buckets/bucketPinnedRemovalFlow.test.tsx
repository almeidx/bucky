/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { connectionId, installAppTestHooks, renderWithMockApi } from "../../test/appTestHarness.js";
import {
  confirmPinnedRemoval,
  connectionWithMissingPinnedBucket,
  missingPinnedBucketList,
  openPinnedRemovalDialog,
  typePinnedRemovalConfirmation,
} from "./bucketPinnedRemovalFlowTestHelpers.js";

describe("bucket pinned removal flow", () => {
  installAppTestHooks();

  it("removes a missing pinned bucket without calling provider delete", async () => {
    const { api } = await renderWithMockApi({
      config: {
        connections: [connectionWithMissingPinnedBucket()],
      },
      api: {
        listBuckets: vi.fn(async () => missingPinnedBucketList()),
      },
    });
    const user = userEvent.setup();

    const dialog = await openPinnedRemovalDialog(user);
    expect(
      within(dialog).getByText(/remote bucket and its contents are unchanged/u),
    ).toBeInTheDocument();
    await typePinnedRemovalConfirmation(user, dialog);
    await confirmPinnedRemoval(user, dialog);

    await waitFor(() =>
      expect(api.updateConnection).toHaveBeenCalledWith(
        expect.objectContaining({
          id: connectionId,
          pinnedBuckets: ["example-backups"],
        }),
      ),
    );
    expect(api.deleteBucket).not.toHaveBeenCalled();
    expect(screen.queryByLabelText("Open bucket missing-archive")).not.toBeInTheDocument();
    expect(screen.getByText("Removed pinned bucket missing-archive.")).toBeInTheDocument();
  });

  it("removes an active missing pinned bucket and clears the active tab", async () => {
    const { api } = await renderWithMockApi({
      state: {
        bucket: "missing-archive",
        loaded: false,
      },
      config: {
        connections: [connectionWithMissingPinnedBucket()],
      },
      api: {
        listBuckets: vi.fn(async () => missingPinnedBucketList()),
        listPrefix: vi.fn(async () => {
          throw new Error("Bucket missing-archive was not found.");
        }),
      },
    });
    const user = userEvent.setup();

    const dialog = await openPinnedRemovalDialog(user);
    await typePinnedRemovalConfirmation(user, dialog);
    await confirmPinnedRemoval(user, dialog);

    await waitFor(() =>
      expect(api.updateConnection).toHaveBeenCalledWith(
        expect.objectContaining({
          id: connectionId,
          pinnedBuckets: ["example-backups"],
        }),
      ),
    );
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenCalledWith(
        expect.objectContaining({
          bucket: undefined,
          loaded: false,
          prefix: "",
          selectedKeys: [],
        }),
      ),
    );
    expect(api.deleteBucket).not.toHaveBeenCalled();
    expect(screen.queryByLabelText("Open bucket missing-archive")).not.toBeInTheDocument();
    expect(
      screen.getAllByText("Removed pinned bucket missing-archive. Choose a bucket.").length,
    ).toBeGreaterThan(0);
  });
});
