/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type { AppState, RendererSnapshot } from "../../../../shared/types.js";
import {
  deferred,
  installAppTestHooks,
  makeActiveTabSwitchSnapshot,
  makeState,
  renderWithMockApi,
} from "../../test/appTestHarness.js";
import {
  archiveBuckets,
  archiveConnectionId,
  clickArchiveConnection,
  primaryBuckets,
  selectedArchiveConnectionState,
  twoConnectionConfig,
} from "./connectionSelectionFlowTestHelpers.js";

describe("connection selection stale activation", () => {
  installAppTestHooks();

  it("does not load selected connection buckets after active tab changes during selection", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const connectionSelection = deferred<AppState>();
    const initialState = makeState();
    const connections = twoConnectionConfig();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    switchedSnapshot.config = {
      ...switchedSnapshot.config,
      connections,
    };
    const listBuckets = vi.fn<BuckyApi["listBuckets"]>(async (id) =>
      id === archiveConnectionId ? archiveBuckets() : primaryBuckets(),
    );
    const { api } = await renderWithMockApi({
      appState: initialState,
      config: { connections },
      api: {
        listBuckets,
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();

    await screen.findByText("manifest.json");
    await screen.findByLabelText("Open bucket example-backups");
    await waitFor(() => expect(api.updateTab).toHaveBeenCalled());
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.updateTab).mockImplementationOnce(() => connectionSelection.promise);
    listBuckets.mockClear();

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
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      connectionSelection.resolve(selectedArchiveConnectionState(initialState));
      await connectionSelection.promise;
    });

    expect(
      await screen.findByText(
        "Connection selection changed. Select the connection again to open it.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
    expect(api.updateTab).toHaveBeenCalledTimes(1);
    expect(listBuckets).not.toHaveBeenCalled();
    expect(screen.queryByLabelText("Open bucket archive")).not.toBeInTheDocument();
  });
});
