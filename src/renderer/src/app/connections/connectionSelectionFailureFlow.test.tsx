/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type { AppState } from "../../../../shared/types.js";
import {
  deferred,
  installAppTestHooks,
  nextTick,
  renderWithMockApi,
} from "../../test/appTestHarness.js";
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
    const persistence = deferred<AppState>();
    vi.mocked(api.updateTab).mockImplementationOnce(() => persistence.promise);
    process.on("unhandledRejection", onUnhandled);
    try {
      const archiveConnection = screen.getByRole("button", {
        name: "Select connection Archive Account",
      });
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
      expect(archiveConnection).toHaveAttribute("aria-busy", "true");
      expect(within(archiveConnection).getByRole("status")).toHaveTextContent("Switching");
      expect(screen.getByText("manifest.json")).toBeInTheDocument();
      persistence.reject(new Error("State store unavailable."));
      await waitFor(() =>
        expect(
          screen.getAllByText("Connection switch failed: State store unavailable.").length,
        ).toBeGreaterThan(0),
      );
      expect(screen.getByText("manifest.json")).toBeInTheDocument();
      expect(screen.getByLabelText("Open bucket example-backups")).toBeInTheDocument();
      expect(listBuckets).not.toHaveBeenCalled();
      expect(archiveConnection).toHaveFocus();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });
});
