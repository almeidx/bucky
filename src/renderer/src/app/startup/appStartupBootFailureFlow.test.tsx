/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import {
  emitNativeMenuCommand,
  installAppTestHooks,
  makeSnapshot,
  makeState,
  nextTick,
  renderWithMockApi,
} from "../../test/appTestHarness.js";
import { trackUnhandledRejections } from "./appStartupFlowTestHelpers.js";

describe("Bucky renderer startup boot failure flow", () => {
  installAppTestHooks();

  it("surfaces startup snapshot failures and retries without unhandled rejection", async () => {
    const rejectionTracker = trackUnhandledRejections();
    const snapshot = makeSnapshot(makeState());
    const snapshotRequest = vi
      .fn<BuckyApi["snapshot"]>()
      .mockRejectedValueOnce(new Error("Snapshot IPC failed."))
      .mockResolvedValueOnce(snapshot);
    try {
      await renderWithMockApi({ api: { snapshot: snapshotRequest } });
      const user = userEvent.setup();

      const alert = await screen.findByRole("alert");
      expect(screen.getByRole("heading", { name: "Bucky couldn't start" })).toBeInTheDocument();
      expect(alert).toHaveTextContent("Snapshot IPC failed.");
      await nextTick();
      expect(rejectionTracker.unhandled).toEqual([]);

      await user.click(screen.getByRole("button", { name: "Retry startup" }));

      expect(await screen.findByText("manifest.json")).toBeInTheDocument();
      expect(snapshotRequest).toHaveBeenCalledTimes(2);
      await nextTick();
      expect(rejectionTracker.unhandled).toEqual([]);
    } finally {
      rejectionTracker.stop();
    }
  });

  it("ignores snapshot-bound native menu commands before startup finishes", async () => {
    const snapshotRequest = vi
      .fn<BuckyApi["snapshot"]>()
      .mockRejectedValue(new Error("Snapshot IPC failed."));
    const { api } = await renderWithMockApi({ api: { snapshot: snapshotRequest } });

    const alert = await screen.findByRole("alert");
    expect(screen.getByRole("heading", { name: "Bucky couldn't start" })).toBeInTheDocument();

    await emitNativeMenuCommand(api, "toggle-inspector");
    await emitNativeMenuCommand(api, "toggle-diagnostics");
    await emitNativeMenuCommand(api, "toggle-transfers");

    await nextTick();
    expect(api.setLayout).not.toHaveBeenCalled();
    expect(alert).toHaveTextContent("Snapshot IPC failed.");
    expect(screen.queryByLabelText("Diagnostics")).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Transfers" })).not.toBeInTheDocument();
  });
});
