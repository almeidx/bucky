/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { installAppTestHooks, nextTick, renderWithMockApi } from "../../test/appTestHarness.js";
import {
  bucketObjectListPrefix,
  dbSnapshotsTab,
  stateWithRestoredTabs,
} from "./tabActivationFlowTestHelpers.js";

describe("tab activation failure flow", () => {
  installAppTestHooks();

  it("surfaces failed tab activation without unhandled rejection", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const secondTab = dbSnapshotsTab();
    const listPrefix = bucketObjectListPrefix();
    const { state } = stateWithRestoredTabs(secondTab);
    const { api } = await renderWithMockApi({ appState: state, api: { listPrefix } });
    const user = userEvent.setup();

    expect(await screen.findByText("example-backups.txt")).toBeInTheDocument();
    await waitFor(() => expect(api.updateTab).toHaveBeenCalled());
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.updateTab).mockRejectedValueOnce(new Error("State store unavailable."));
    vi.mocked(api.listPrefix).mockClear();
    process.on("unhandledRejection", onUnhandled);
    try {
      await user.click(screen.getByLabelText("Activate tab s3://db-snapshots/nightly/"));

      await waitFor(() => expect(api.updateTab).toHaveBeenLastCalledWith(secondTab));
      expect(api.updateTab).toHaveBeenCalledTimes(1);
      expect(
        screen.getAllByText("Activate tab failed: State store unavailable.").length,
      ).toBeGreaterThan(0);
      expect(screen.getByText("example-backups.txt")).toBeInTheDocument();
      expect(screen.queryByText("db-snapshots.txt")).not.toBeInTheDocument();
      expect(api.listPrefix).not.toHaveBeenCalled();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });
});
