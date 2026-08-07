/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type { ConnectionId, RendererSnapshot } from "../../../../shared/types.js";
import {
  connectionId,
  deferred,
  installAppTestHooks,
  makeActiveTabSwitchSnapshot,
  makeSnapshot,
  makeState,
  renderWithMockApi,
} from "../../test/appTestHarness.js";

describe("connection removal stale flow", () => {
  installAppTestHooks();

  it("does not switch tabs when a stale dialog removes an inactive connection", async () => {
    const backupConnectionId = "conn_archive" as ConnectionId;
    const baseConnection = makeSnapshot(makeState()).config.connections[0]!;
    const archiveConnection: RendererSnapshot["config"]["connections"][number] = {
      ...baseConnection,
      id: backupConnectionId,
      displayName: "Archive Account",
      provider: "backblaze-b2",
      endpoint: "https://s3.us-west-004.backblazeb2.com",
      region: "us-west-004",
      maskedAccessKeyId: "B2...TEST",
    };
    const connections: RendererSnapshot["config"]["connections"] = [
      baseConnection,
      archiveConnection,
    ];
    const archiveState = makeState({
      connectionId: backupConnectionId,
      bucket: "archive",
      prefix: "archive/",
      loaded: false,
    });
    const activeArchiveSnapshot = makeSnapshot(archiveState);
    activeArchiveSnapshot.config.connections = connections;
    const afterRemovalSnapshot = makeSnapshot(makeState());
    afterRemovalSnapshot.config.connections = [archiveConnection];
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const { api } = await renderWithMockApi({
      config: { connections },
      api: {
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
        removeConnection: vi.fn(async () => afterRemovalSnapshot),
      },
    });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");

    await user.click(screen.getByRole("button", { name: "Edit active connection" }));
    await user.click(screen.getByRole("button", { name: "Remove connection" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Remove Connection" });

    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(activeArchiveSnapshot);
    });
    vi.mocked(api.updateTab).mockClear();

    await user.click(within(dialog).getByRole("button", { name: "Confirm remove connection" }));

    await waitFor(() => expect(api.removeConnection).toHaveBeenCalledWith(connectionId));
    expect(api.updateTab).not.toHaveBeenCalled();
    expect(screen.queryByRole("alertdialog", { name: "Remove Connection" })).toBeNull();
    expect(screen.queryByLabelText("Select connection AWS")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Select connection Archive Account")).toBeInTheDocument();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
  });

  it("does not clear a newer active tab when last-connection cleanup fails late", async () => {
    type UpdateTabResult = Awaited<ReturnType<BuckyApi["updateTab"]>>;
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const cleanupUpdate = deferred<UpdateTabResult>();
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    switchedSnapshot.config.connections = [];
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.updateTab).mockImplementationOnce(() => cleanupUpdate.promise);

    await user.click(screen.getByRole("button", { name: "Edit active connection" }));
    await user.click(screen.getByRole("button", { name: "Remove connection" }));
    await user.click(screen.getByRole("button", { name: "Confirm remove connection" }));

    await waitFor(() => expect(api.removeConnection).toHaveBeenCalledWith(connectionId));
    await waitFor(() => expect(api.updateTab).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      cleanupUpdate.reject(new Error("State store unavailable."));
      await cleanupUpdate.promise.catch(() => undefined);
    });

    expect(
      await screen.findByText("Tab context changed. Repeat the tab action to continue."),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Connection removal cleanup failed: State store unavailable."),
    ).not.toBeInTheDocument();
    expect(screen.getByLabelText("Connection count: 0")).toHaveTextContent("0");
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
    expect(screen.queryByText("manifest.json")).toBeInTheDocument();
  });

  it("does not clear rows when last-connection cleanup resolves for a stale tab", async () => {
    const initialState = makeState();
    const staleState = makeActiveTabSwitchSnapshot(initialState).state;
    const { api } = await renderWithMockApi({ appState: initialState });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.updateTab).mockResolvedValueOnce(staleState);

    await user.click(screen.getByRole("button", { name: "Edit active connection" }));
    await user.click(screen.getByRole("button", { name: "Remove connection" }));
    await user.click(screen.getByRole("button", { name: "Confirm remove connection" }));

    await waitFor(() => expect(api.removeConnection).toHaveBeenCalledWith(connectionId));
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenCalledWith(
        expect.objectContaining({
          connectionId: undefined,
          bucket: undefined,
          prefix: "",
          loaded: false,
        }),
      ),
    );
    expect(
      await screen.findByText("View state changed. Repeat the action to continue."),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Connection count: 0")).toHaveTextContent("0");
    expect(screen.queryByRole("alertdialog", { name: "Remove Connection" })).toBeNull();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("");
    expect(screen.queryByText("manifest.json")).toBeInTheDocument();
  });
});
