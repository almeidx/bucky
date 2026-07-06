/* @vitest-environment jsdom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { RendererSnapshot } from "../../../../shared/types.js";
import {
  connectionId,
  deferred,
  installAppTestHooks,
  makeActiveTabSwitchSnapshot,
  makeState,
  renderWithMockApi,
} from "../../test/appTestHarness.js";
import { saveAndOpenManualBucket, saveManualBucket } from "./manualBucketGuardFlowTestHelpers.js";

describe("manual bucket save stale guard flow", () => {
  installAppTestHooks();

  it("does not open manual buckets after active tab changes during save", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const updateConnection = deferred<RendererSnapshot>();
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        updateConnection: vi.fn(() => updateConnection.promise),
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    await waitFor(() => expect(api.updateTab).toHaveBeenCalled());
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.listPrefix).mockClear();
    vi.mocked(api.listBuckets).mockClear();

    await saveAndOpenManualBucket(user, "logs");

    await waitFor(() =>
      expect(api.updateConnection).toHaveBeenCalledWith({
        id: connectionId,
        pinnedBuckets: ["example-backups", "logs"],
      }),
    );
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      updateConnection.resolve(switchedSnapshot);
      await updateConnection.promise;
    });

    expect(
      await screen.findByText(
        "Manual bucket context changed. Open the bucket dialog again to continue.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Manual Bucket dialog" })).toBeNull();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
    expect(api.updateTab).not.toHaveBeenCalled();
    expect(api.listPrefix).not.toHaveBeenCalled();
    expect(api.listBuckets).not.toHaveBeenCalled();
  });

  it("does not restore stale active tabs after manual bucket save snapshots", async () => {
    const initialState = makeState();
    const staleSnapshot = makeActiveTabSwitchSnapshot(initialState);
    staleSnapshot.config.connections = staleSnapshot.config.connections.map((connection) =>
      connection.id === connectionId
        ? { ...connection, pinnedBuckets: ["example-backups", "logs"] }
        : connection,
    );
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        updateConnection: vi.fn(async () => staleSnapshot),
      },
    });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.listPrefix).mockClear();
    vi.mocked(api.listBuckets).mockClear();

    await saveManualBucket(user, "logs");

    await waitFor(() =>
      expect(api.updateConnection).toHaveBeenCalledWith({
        id: connectionId,
        pinnedBuckets: ["example-backups", "logs"],
      }),
    );
    expect(
      await screen.findByText(
        "Manual bucket context changed. Open the bucket dialog again to continue.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Manual Bucket dialog" })).toBeNull();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("");
    expect(api.updateTab).not.toHaveBeenCalled();
    expect(api.listPrefix).not.toHaveBeenCalled();
    expect(api.listBuckets).not.toHaveBeenCalled();
  });
});
