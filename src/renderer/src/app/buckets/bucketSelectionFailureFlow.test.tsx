/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
  installAppTestHooks,
  makeSnapshot,
  makeState,
  nextTick,
} from "../../test/appTestHarness.js";
import {
  bucketJsonListPrefix,
  renderBucketSelectionReady,
  selectableBuckets,
} from "./bucketSelectionFlowTestHelpers.js";

describe("bucket selection failure flow", () => {
  installAppTestHooks();

  it("surfaces bucket selection persistence failures without loading the new bucket", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const baseConnection = makeSnapshot(makeState()).config.connections[0]!;
    const listBuckets = vi.fn(async () => selectableBuckets("example-backups", "reports"));
    const listPrefix = bucketJsonListPrefix();
    const { api, user } = await renderBucketSelectionReady({
      config: {
        connections: [
          {
            ...baseConnection,
            pinnedBuckets: ["example-backups", "reports"],
          },
        ],
      },
      api: { listBuckets, listPrefix },
    });
    await screen.findByText("example-backups.json");
    await screen.findByLabelText("Open bucket reports");
    vi.mocked(api.updateTab).mockClear();
    listPrefix.mockClear();
    vi.mocked(api.updateTab).mockRejectedValueOnce(new Error("State store unavailable."));
    process.on("unhandledRejection", onUnhandled);
    try {
      await user.click(screen.getByLabelText("Open bucket reports"));

      await waitFor(() =>
        expect(api.updateTab).toHaveBeenLastCalledWith(
          expect.objectContaining({
            bucket: "reports",
            prefix: "",
          }),
        ),
      );
      expect(
        screen.getAllByText(
          "Bucket selection failed: State store unavailable. Select the bucket again to retry.",
        ).length,
      ).toBeGreaterThan(0);
      expect(screen.getByText("example-backups.json")).toBeInTheDocument();
      expect(screen.queryByText("reports.json")).not.toBeInTheDocument();
      expect(listPrefix).not.toHaveBeenCalled();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });
});
