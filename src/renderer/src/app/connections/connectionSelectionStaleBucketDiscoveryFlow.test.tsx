/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import { chooseSidebarBucketAction } from "../../components/chrome/sidebarBucketActionsTestHelpers.js";
import { deferred, installAppTestHooks, renderWithMockApi } from "../../test/appTestHarness.js";
import {
  archiveBuckets,
  archiveConnectionId,
  clickArchiveConnection,
  primaryBuckets,
  twoConnectionConfig,
  type BucketListResult,
} from "./connectionSelectionFlowTestHelpers.js";

describe("connection selection stale bucket discovery", () => {
  installAppTestHooks();

  it("ignores stale bucket discovery after switching connections", async () => {
    const stalePrimaryBuckets = deferred<BucketListResult>();
    let primaryBucketCalls = 0;
    const listBuckets = vi.fn<BuckyApi["listBuckets"]>((id) => {
      if (id === archiveConnectionId) {
        return Promise.resolve(archiveBuckets());
      }
      primaryBucketCalls += 1;
      if (primaryBucketCalls === 1) {
        return Promise.resolve(primaryBuckets());
      }
      return stalePrimaryBuckets.promise;
    });
    const { api } = await renderWithMockApi({
      config: { connections: twoConnectionConfig() },
      api: { listBuckets },
    });
    const user = userEvent.setup();

    expect(await screen.findByLabelText("Open bucket example-backups")).toBeInTheDocument();
    await chooseSidebarBucketAction(user, "Refresh buckets");
    await waitFor(() => expect(listBuckets).toHaveBeenCalledTimes(2));
    vi.mocked(api.updateTab).mockClear();

    await clickArchiveConnection(user);

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          connectionId: archiveConnectionId,
          bucket: undefined,
          prefix: "",
          filterText: "",
          sort: undefined,
          selectedKeys: [],
          selectedRowIds: [],
          loaded: false,
          historyBack: [],
          historyForward: [],
        }),
      ),
    );
    await waitFor(() =>
      expect(screen.queryByLabelText("Open bucket example-backups")).not.toBeInTheDocument(),
    );
    expect(await screen.findByLabelText("Open bucket archive")).toBeInTheDocument();
    await waitFor(() => expect(api.listBuckets).toHaveBeenLastCalledWith(archiveConnectionId));

    stalePrimaryBuckets.resolve(primaryBuckets());

    await waitFor(() =>
      expect(screen.queryByLabelText("Open bucket example-backups")).not.toBeInTheDocument(),
    );
    expect(screen.getByLabelText("Open bucket archive")).toBeInTheDocument();
  });
});
