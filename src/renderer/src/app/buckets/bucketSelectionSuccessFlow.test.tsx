/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { connectionId, deferred, installAppTestHooks } from "../../test/appTestHarness.js";
import {
  bucketWelcomeListPrefix,
  renderBucketSelectionReady,
  selectableBuckets,
} from "./bucketSelectionFlowTestHelpers.js";

describe("bucket selection success flow", () => {
  installAppTestHooks();

  it("opens an existing bucket from the sidebar switcher", async () => {
    const listPrefix = bucketWelcomeListPrefix();
    const { api, user } = await renderBucketSelectionReady({
      api: {
        listBuckets: vi.fn(async () => selectableBuckets("example-backups", "logs")),
        listPrefix,
      },
    });

    expect(await screen.findByLabelText("Open bucket logs")).toBeInTheDocument();
    expect(await screen.findByText("example-backups-welcome.txt")).toBeInTheDocument();
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.listPrefix).mockClear();
    const pendingPrefix = deferred<Awaited<ReturnType<typeof listPrefix>>>();
    listPrefix.mockImplementationOnce(() => pendingPrefix.promise);

    await user.click(screen.getByLabelText("Open bucket logs"));

    await waitFor(() =>
      expect(
        vi
          .mocked(api.updateTab)
          .mock.calls.some(
            ([tab]) =>
              tab.bucket === "logs" &&
              tab.prefix === "" &&
              tab.filterText === "" &&
              tab.sort === undefined &&
              tab.loaded === false &&
              tab.selectedKeys.length === 0 &&
              (tab.selectedRowIds?.length ?? 0) === 0 &&
              (tab.historyBack?.length ?? 0) === 0 &&
              (tab.historyForward?.length ?? 0) === 0,
          ),
      ).toBe(true),
    );
    await waitFor(() =>
      expect(listPrefix).toHaveBeenLastCalledWith(
        expect.objectContaining({
          connectionId,
          bucket: "logs",
          prefix: "",
        }),
      ),
    );
    expect(screen.queryByText("example-backups-welcome.txt")).not.toBeInTheDocument();
    expect(screen.getByRole("status", { name: "Loading objects" })).toBeInTheDocument();
    expect(screen.getAllByText("Loading prefix.").length).toBeGreaterThan(0);
    await act(async () => {
      pendingPrefix.resolve({
        bucket: "logs",
        prefix: "",
        rows: [
          {
            id: "object:logs/welcome.txt",
            type: "object",
            key: "welcome.txt",
            displayName: "logs-welcome.txt",
            size: 18,
          },
        ],
        isTruncated: false,
        loadedCount: 1,
        statusMessage: "End of prefix.",
      });
    });
    expect(await screen.findByText("logs-welcome.txt")).toBeInTheDocument();
    expect(screen.queryByText("example-backups-welcome.txt")).not.toBeInTheDocument();
  });
});
