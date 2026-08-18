/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { ConnectionId, RendererSnapshot } from "../../../../shared/types.js";
import { baseConnection, openActiveConnectionEditor } from "./connectionEditorFlowTestHelpers.js";
import {
  connectionId,
  deferred,
  installAppTestHooks,
  makeActiveTabSwitchSnapshot,
  makeSnapshot,
  makeState,
  nextTick,
  renderWithMockApi,
} from "../../test/appTestHarness.js";

describe("connection editor validation stale flow", () => {
  installAppTestHooks();

  it("does not refresh tested-connection buckets after validation switches to another active tab", async () => {
    const backupConnectionId = "conn_archive" as ConnectionId;
    const base = baseConnection();
    const archiveConnection: RendererSnapshot["config"]["connections"][number] = {
      ...base,
      id: backupConnectionId,
      displayName: "Archive Account",
      provider: "backblaze-b2",
      endpoint: "https://s3.us-west-004.backblazeb2.com",
      region: "us-west-004",
      maskedAccessKeyId: "B2...TEST",
    };
    const connections: RendererSnapshot["config"]["connections"] = [base, archiveConnection];
    const initialSnapshot = makeSnapshot(makeState());
    initialSnapshot.config.connections = connections;
    const archiveSnapshot = makeSnapshot(
      makeState({
        connectionId: backupConnectionId,
        bucket: "archive",
        prefix: "archive/",
        loaded: false,
      }),
    );
    archiveSnapshot.config.connections = connections;
    const snapshotRequest = vi
      .fn()
      .mockResolvedValueOnce(initialSnapshot)
      .mockResolvedValueOnce(archiveSnapshot);
    const testConnection = vi.fn(async () => ({
      ok: true,
      checkedAt: "2026-06-06T00:00:00.000Z",
      message: "Connected.",
    }));
    const listBuckets = vi.fn(async (id: ConnectionId) =>
      id === backupConnectionId
        ? [{ name: "archive", status: "verified" as const, manuallyPinned: false }]
        : [{ name: "example-backups", status: "verified" as const, manuallyPinned: false }],
    );
    const { api } = await renderWithMockApi({
      api: {
        snapshot: snapshotRequest,
        testConnection,
        listBuckets,
      },
    });
    const user = userEvent.setup();

    await screen.findByText("manifest.json");
    vi.mocked(api.listBuckets).mockClear();
    await openActiveConnectionEditor(user);
    await user.click(screen.getByRole("button", { name: "Test connection" }));

    await waitFor(() => expect(testConnection).toHaveBeenCalledWith(connectionId));
    const validationAlert = (await screen.findByText("Connection verified")).closest(
      '[data-slot="alert"]',
    );
    expect(validationAlert).toHaveTextContent("Connected.");
    await nextTick();
    expect(api.listBuckets).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Select connection Archive Account")).toBeInTheDocument();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("");
  });

  it("does not refresh tested-connection buckets after live active tab changes during validation", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const snapshotRefresh = deferred<RendererSnapshot>();
    const initialState = makeState();
    const initialSnapshot = makeSnapshot(initialState);
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const snapshotRequest = vi
      .fn()
      .mockResolvedValueOnce(initialSnapshot)
      .mockImplementationOnce(() => snapshotRefresh.promise);
    const testConnection = vi.fn(async () => ({
      ok: true,
      checkedAt: "2026-06-06T00:00:00.000Z",
      message: "Connected.",
    }));
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        snapshot: snapshotRequest,
        testConnection,
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();

    await screen.findByText("manifest.json");
    vi.mocked(api.listBuckets).mockClear();
    await openActiveConnectionEditor(user);
    await user.click(screen.getByRole("button", { name: "Test connection" }));

    await waitFor(() => expect(testConnection).toHaveBeenCalledWith(connectionId));
    await waitFor(() => expect(snapshotRequest).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      snapshotRefresh.resolve(initialSnapshot);
      await snapshotRefresh.promise;
    });

    const validationAlert = (await screen.findByText("Connection verified")).closest(
      '[data-slot="alert"]',
    );
    expect(validationAlert).toHaveTextContent("Connected.");
    await nextTick();
    expect(api.listBuckets).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
  });
});
