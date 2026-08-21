/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import { userEvent, type UserEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type { ConnectionId, RendererSnapshot } from "../../../../shared/types.js";
import {
  connectionId,
  installAppTestHooks,
  makeActiveTabSwitchSnapshot,
  makeSnapshot,
  makeState,
  nextTick,
  renderWithMockApi,
} from "../../test/appTestHarness.js";

type Connections = RendererSnapshot["config"]["connections"];

const backupConnectionId = "conn_archive" as ConnectionId;

function archiveConnection(): Connections[number] {
  return {
    ...makeSnapshot(makeState()).config.connections[0]!,
    id: backupConnectionId,
    displayName: "Archive Account",
    provider: "backblaze-b2",
    endpoint: "https://s3.us-west-004.backblazeb2.com",
    region: "us-west-004",
    maskedAccessKeyId: "B2...TEST",
  };
}

function twoConnections(): Connections {
  return [makeSnapshot(makeState()).config.connections[0]!, archiveConnection()];
}

async function openRemoveConnectionDialog(user: UserEvent): Promise<HTMLElement> {
  await user.click(await screen.findByRole("button", { name: "Edit active connection" }));
  await user.click(screen.getByRole("button", { name: "Remove connection" }));
  return await screen.findByRole("alertdialog", { name: "Remove Connection" });
}

async function confirmRemoveActiveConnection(user: UserEvent): Promise<void> {
  const dialog = await openRemoveConnectionDialog(user);
  await user.click(within(dialog).getByRole("button", { name: "Confirm remove connection" }));
}

describe("connection removal flow", () => {
  installAppTestHooks();

  it("removes the active connection from the editor and switches to the remaining connection", async () => {
    const listBuckets = vi.fn(async (id: ConnectionId) =>
      id === backupConnectionId
        ? [{ name: "archive", status: "verified" as const, manuallyPinned: false }]
        : [{ name: "example-backups", status: "verified" as const, manuallyPinned: false }],
    );
    const { api } = await renderWithMockApi({
      config: { connections: twoConnections() },
      api: { listBuckets },
    });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();
    listBuckets.mockClear();

    const dialog = await openRemoveConnectionDialog(user);
    expect(within(dialog).getByText(/Remove AWS/u)).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Confirm remove connection" }));

    await waitFor(() => expect(api.removeConnection).toHaveBeenCalledWith(connectionId));
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          connectionId: backupConnectionId,
          bucket: undefined,
          prefix: "",
          filterText: "",
          selectedKeys: [],
          selectedRowIds: [],
        }),
      ),
    );
    expect(screen.queryByLabelText("Select connection AWS")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Select connection Archive Account")).toBeInTheDocument();
    expect(await screen.findByLabelText("Open bucket archive")).toBeInTheDocument();
    expect(listBuckets).toHaveBeenCalledWith(backupConnectionId);
  });

  it("cancels connection removal from the confirmation dialog", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();

    const dialog = await openRemoveConnectionDialog(user);
    await user.click(within(dialog).getByRole("button", { name: "Cancel remove connection" }));

    await waitFor(() =>
      expect(
        screen.queryByRole("alertdialog", { name: "Remove Connection" }),
      ).not.toBeInTheDocument(),
    );
    expect(api.removeConnection).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Select connection AWS")).toBeInTheDocument();
  });

  it("surfaces connection removal failures without closing the confirmation", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const { api } = await renderWithMockApi({
      api: {
        removeConnection: vi.fn(async () => {
          throw new Error("Secret deletion failed.");
        }),
      },
    });
    const user = userEvent.setup();
    process.on("unhandledRejection", onUnhandled);
    try {
      await confirmRemoveActiveConnection(user);

      await waitFor(() => expect(api.removeConnection).toHaveBeenCalledWith(connectionId));
      const dialog = screen.getByRole("alertdialog", { name: "Remove Connection" });
      const alert = await within(dialog).findByRole("alert", { name: "Action failed" });
      expect(alert).toHaveTextContent("Connection removal failed: Secret deletion failed.");
      expect(screen.getByLabelText("Select connection AWS")).toBeInTheDocument();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("clears the active shell when removing the last connection", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();

    await confirmRemoveActiveConnection(user);

    await waitFor(() => expect(api.removeConnection).toHaveBeenCalledWith(connectionId));
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          connectionId: undefined,
          bucket: undefined,
          prefix: "",
          filterText: "",
          selectedKeys: [],
          selectedRowIds: [],
        }),
      ),
    );
    expect(screen.queryByLabelText("Select connection AWS")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Connection count: 0")).toHaveTextContent("0");
    expect(
      await screen.findByRole("region", { name: "Connect your first storage account" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("manifest.json")).not.toBeInTheDocument();
  });

  it("clears stale rows when last-connection cleanup persistence fails", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.updateTab).mockRejectedValueOnce(new Error("State store unavailable."));
    process.on("unhandledRejection", onUnhandled);
    try {
      await confirmRemoveActiveConnection(user);

      await waitFor(() => expect(api.removeConnection).toHaveBeenCalledWith(connectionId));
      await waitFor(() =>
        expect(
          screen.getAllByText("Connection removal cleanup failed: State store unavailable.").length,
        ).toBeGreaterThan(0),
      );
      expect(screen.queryByLabelText("Select connection AWS")).not.toBeInTheDocument();
      expect(screen.getByLabelText("Connection count: 0")).toHaveTextContent("0");
      expect(screen.queryByText("manifest.json")).not.toBeInTheDocument();
      expect(screen.queryByRole("alertdialog", { name: "Remove Connection" })).toBeNull();
      expect(screen.queryByRole("button", { name: "Retry refresh" })).not.toBeInTheDocument();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("does not switch tabs when a stale dialog removes an inactive connection", async () => {
    const connections = twoConnections();
    const archiveState = makeState({
      connectionId: backupConnectionId,
      bucket: "archive",
      prefix: "archive/",
      loaded: false,
    });
    const activeArchiveSnapshot = makeSnapshot(archiveState);
    activeArchiveSnapshot.config.connections = connections;
    const afterRemovalSnapshot = makeSnapshot(makeState());
    afterRemovalSnapshot.config.connections = [connections[1]!];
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

    const dialog = await openRemoveConnectionDialog(user);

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
    const cleanupUpdate = Promise.withResolvers<UpdateTabResult>();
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

    await confirmRemoveActiveConnection(user);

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

    await confirmRemoveActiveConnection(user);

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
