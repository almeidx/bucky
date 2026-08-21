/* oxlint-disable vitest/require-mock-type-parameters */
import { act, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { expect, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type { RendererSnapshot } from "../../../../shared/types.js";
import { chooseSidebarBucketAction } from "../../components/chrome/sidebarBucketActionsTestHelpers.js";
import {
  connectionId,
  makeActiveTabSwitchSnapshot,
  makeState,
  renderWithMockApi,
} from "../../test/appTestHarness.js";

export type BucketListResult = Awaited<ReturnType<BuckyApi["listBuckets"]>>;

type DeferredBucketList = PromiseWithResolvers<BucketListResult>;
interface SnapshotSwitchRender {
  switchActiveTab(): void;
}

export async function renderStaleStartupBucketDiscovery(): Promise<{
  bucketList: DeferredBucketList;
  switchActiveTab(): void;
}> {
  const bucketList = Promise.withResolvers<BucketListResult>();
  const listBuckets = vi.fn<BuckyApi["listBuckets"]>(() => bucketList.promise);
  const render = await renderWithSnapshotSwitch(listBuckets);

  await waitFor(() => expect(listBuckets).toHaveBeenCalledWith(connectionId));
  expect(await screen.findByText("Loading buckets.")).toBeInTheDocument();

  return {
    bucketList,
    switchActiveTab: render.switchActiveTab,
  };
}

export async function renderStaleExplicitBucketRefresh(): Promise<{
  bucketRefresh: DeferredBucketList;
  switchActiveTab(): void;
}> {
  const bucketRefresh = Promise.withResolvers<BucketListResult>();
  const listBuckets = vi
    .fn<BuckyApi["listBuckets"]>()
    .mockResolvedValueOnce([bucket("example-backups")])
    .mockImplementationOnce(() => bucketRefresh.promise);
  const render = await renderWithSnapshotSwitch(listBuckets);
  const user = userEvent.setup();

  expect(await screen.findByLabelText("Open bucket example-backups")).toBeInTheDocument();
  await chooseSidebarBucketAction(user, "Refresh buckets");
  await waitFor(() => expect(listBuckets).toHaveBeenCalledTimes(2));
  expect(
    await screen.findByText("Refreshing buckets; current results remain available."),
  ).toBeInTheDocument();

  return {
    bucketRefresh,
    switchActiveTab: render.switchActiveTab,
  };
}

export function bucket(name: string): BucketListResult[number] {
  return { name, status: "verified", manuallyPinned: false };
}

export async function resolveBucketList(
  request: DeferredBucketList,
  buckets: BucketListResult,
): Promise<void> {
  await act(async () => {
    request.resolve(buckets);
    await request.promise;
  });
}

export async function rejectBucketList(request: DeferredBucketList, error: Error): Promise<void> {
  await act(async () => {
    request.reject(error);
    await request.promise.catch(() => undefined);
  });
}

export async function expectSwitchedTabVisible(): Promise<void> {
  await waitFor(() => expect(screen.queryByText("Loading buckets.")).not.toBeInTheDocument());
  expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
}

async function renderWithSnapshotSwitch(
  listBuckets: BuckyApi["listBuckets"],
): Promise<SnapshotSwitchRender> {
  let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
  const initialState = makeState();
  const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
  await renderWithMockApi({
    appState: initialState,
    api: {
      listBuckets,
      onSnapshotChanged: vi.fn<BuckyApi["onSnapshotChanged"]>((callback) => {
        pushSnapshot = callback;
        return () => undefined;
      }),
    },
  });

  await waitFor(() => expect(pushSnapshot).toBeDefined());

  return {
    switchActiveTab: () => {
      act(() => {
        pushSnapshot?.(switchedSnapshot);
      });
    },
  };
}
