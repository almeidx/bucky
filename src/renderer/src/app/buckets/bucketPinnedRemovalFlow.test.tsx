/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type { AppState, BrowseTabState, RendererSnapshot } from "../../../../shared/types.js";
import {
  connectionId,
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

const pinnedRemovalDialogName = "Remove Pinned Bucket";

describe("bucket pinned removal flow", () => {
  installAppTestHooks();

  it("removes a missing pinned bucket without calling provider delete", async () => {
    const { api } = await renderPinnedRemoval();
    const user = userEvent.setup();

    const dialog = await openPinnedRemovalDialog(user);
    expect(
      within(dialog).getByText(/remote bucket and its contents are unchanged/u),
    ).toBeInTheDocument();
    await typePinnedRemovalConfirmation(user, dialog);
    await confirmPinnedRemoval(user, dialog);

    await expectPinRemovalPersisted(api);
    expect(api.deleteBucket).not.toHaveBeenCalled();
    expect(screen.queryByLabelText("Open bucket missing-archive")).not.toBeInTheDocument();
    expect(screen.getByText("Removed pinned bucket missing-archive.")).toBeInTheDocument();
  });

  it("removes an active missing pinned bucket and clears the active tab", async () => {
    const { api } = await renderPinnedRemoval({
      state: { bucket: "missing-archive", loaded: false },
      api: {
        listPrefix: vi.fn<BuckyApi["listPrefix"]>(async () => {
          throw new Error("Bucket missing-archive was not found.");
        }),
      },
    });
    const user = userEvent.setup();

    const dialog = await openPinnedRemovalDialog(user);
    await typePinnedRemovalConfirmation(user, dialog);
    await confirmPinnedRemoval(user, dialog);

    await expectPinRemovalPersisted(api);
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

  it("keeps pinned bucket removal retryable when config persistence fails", async () => {
    const { api } = await renderPinnedRemoval({
      api: {
        updateConnection: vi.fn<BuckyApi["updateConnection"]>(async () => {
          throw new Error("Config store unavailable.");
        }),
      },
    });
    const user = userEvent.setup();

    const dialog = await openPinnedRemovalDialog(user);
    await typePinnedRemovalConfirmation(user, dialog);
    await confirmPinnedRemoval(user, dialog);

    await expectPinRemovalPersisted(api);
    expect(api.deleteBucket).not.toHaveBeenCalled();
    expect(await within(dialog).findByRole("alert", { name: "Action failed" })).toHaveTextContent(
      "Remove pinned bucket failed: Config store unavailable.",
    );
    expect(screen.getByRole("alertdialog", { name: pinnedRemovalDialogName })).toBeInTheDocument();
    expect(screen.getByLabelText("Open bucket missing-archive")).toBeInTheDocument();
  });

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
    const { api } = await renderPinnedRemoval({
      appState: initialState,
      api: {
        onSnapshotChanged: vi.fn<BuckyApi["onSnapshotChanged"]>((callback) => {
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
    expect(screen.queryByRole("alertdialog", { name: pinnedRemovalDialogName })).toBeNull();
    expect(api.updateConnection).not.toHaveBeenCalled();
    expect(api.deleteBucket).not.toHaveBeenCalled();
  });
});

async function renderPinnedRemoval({
  api = {},
  appState,
  state,
}: {
  api?: Partial<BuckyApi>;
  appState?: AppState;
  state?: Partial<BrowseTabState>;
} = {}): Promise<{ api: BuckyApi }> {
  return renderWithMockApi({
    ...(appState ? { appState } : {}),
    ...(state ? { state } : {}),
    config: {
      connections: [connectionWithMissingPinnedBucket(appState ?? makeState())],
    },
    api: {
      listBuckets: vi.fn<BuckyApi["listBuckets"]>(async () => missingPinnedBucketList()),
      ...api,
    },
  });
}

async function expectPinRemovalPersisted(api: BuckyApi): Promise<void> {
  await waitFor(() =>
    expect(api.updateConnection).toHaveBeenCalledWith(
      expect.objectContaining({
        id: connectionId,
        pinnedBuckets: ["example-backups"],
      }),
    ),
  );
}
