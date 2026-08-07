/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import { installAppTestHooks, nextTick, renderWithMockApi } from "../../test/appTestHarness.js";
import {
  archiveBuckets,
  archiveConnectionId,
  clickArchiveConnection,
  primaryBuckets,
  twoConnectionConfig,
} from "./connectionSelectionFlowTestHelpers.js";

describe("connection selection persistence failures", () => {
  installAppTestHooks();

  it("surfaces connection switch persistence failures without replacing the current listing", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const listBuckets = vi.fn<BuckyApi["listBuckets"]>(async (id) =>
      id === archiveConnectionId ? archiveBuckets() : primaryBuckets(),
    );
    const { api } = await renderWithMockApi({
      config: { connections: twoConnectionConfig() },
      api: { listBuckets },
    });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();
    listBuckets.mockClear();
    vi.mocked(api.updateTab).mockRejectedValueOnce(new Error("State store unavailable."));
    process.on("unhandledRejection", onUnhandled);
    try {
      await clickArchiveConnection(user);

      await waitFor(() =>
        expect(api.updateTab).toHaveBeenLastCalledWith(
          expect.objectContaining({
            connectionId: archiveConnectionId,
            bucket: undefined,
            prefix: "",
          }),
        ),
      );
      expect(
        screen.getAllByText("Connection switch failed: State store unavailable.").length,
      ).toBeGreaterThan(0);
      expect(screen.getByText("manifest.json")).toBeInTheDocument();
      expect(screen.getByLabelText("Open bucket example-backups")).toBeInTheDocument();
      expect(listBuckets).not.toHaveBeenCalled();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });
});
