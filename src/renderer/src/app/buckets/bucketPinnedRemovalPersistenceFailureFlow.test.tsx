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

describe("bucket pinned removal persistence failure flow", () => {
  installAppTestHooks();

  it("keeps pinned bucket removal retryable when config persistence fails", async () => {
    const { api } = await renderWithMockApi({
      config: {
        connections: [connectionWithMissingPinnedBucket()],
      },
      api: {
        listBuckets: vi.fn(async () => missingPinnedBucketList()),
        updateConnection: vi.fn(async () => {
          throw new Error("Config store unavailable.");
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
    expect(api.deleteBucket).not.toHaveBeenCalled();
    expect(await within(dialog).findByRole("alert", { name: "Action failed" })).toHaveTextContent(
      "Remove pinned bucket failed: Config store unavailable.",
    );
    expect(screen.getByRole("alertdialog", { name: "Remove Pinned Bucket" })).toBeInTheDocument();
    expect(screen.getByLabelText("Open bucket missing-archive")).toBeInTheDocument();
  });
});
