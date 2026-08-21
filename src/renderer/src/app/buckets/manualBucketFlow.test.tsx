/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import { userEvent, type UserEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type { BucketSummary, RendererSnapshot } from "../../../../shared/types.js";
import { chooseSidebarBucketAction } from "../../components/chrome/sidebarBucketActionsTestHelpers.js";
import {
  connectionId,
  installAppTestHooks,
  makeActiveTabSwitchSnapshot,
  makeSnapshot,
  makeState,
  nextTick,
  renderWithMockApi,
} from "../../test/appTestHarness.js";
import { saveAndOpenManualBucket, saveManualBucket } from "./manualBucketGuardFlowTestHelpers.js";
import {
  fillManualBucketName,
  manualBucketHeadingName,
  manualBucketInputName,
  openManualBucketDialog,
} from "./manualBucketInputFlowTestHelpers.js";

const exampleBackups: BucketSummary = {
  name: "example-backups",
  status: "verified",
  manuallyPinned: false,
};

const staleManualBucketStatus =
  "Manual bucket context changed. Open the bucket dialog again to continue.";

describe("manual bucket flow", () => {
  installAppTestHooks();

  it("pins a manual bucket from the sidebar and opens it", async () => {
    const listBuckets = vi
      .fn<BuckyApi["listBuckets"]>()
      .mockResolvedValueOnce([exampleBackups])
      .mockResolvedValueOnce([exampleBackups, pinnedBucket("reports", "verified")]);
    const listPrefix = listPrefixReturning("welcome.txt");
    const { api } = await renderWithMockApi({ api: { listBuckets, listPrefix } });
    const user = userEvent.setup();

    await chooseSidebarBucketAction(user, "Add manual bucket");
    await user.type(screen.getByLabelText(manualBucketInputName), "s3://reports/archive/2026.csv");
    await user.click(screen.getByRole("button", { name: "Save and open manual bucket" }));

    await waitFor(() =>
      expect(api.updateConnection).toHaveBeenCalledWith({
        id: connectionId,
        pinnedBuckets: ["example-backups", "reports"],
      }),
    );
    expect(await screen.findByLabelText("Open bucket reports")).toBeInTheDocument();
    await waitFor(() => expect(listBuckets).toHaveBeenLastCalledWith(connectionId));
    await expectLastListPrefix(listPrefix, "reports");
    expect(await screen.findByText("welcome.txt")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText("Object list")).toHaveFocus());
  });

  it("opens an already pinned manual bucket without rewriting connection config", async () => {
    const listPrefix = listPrefixReturning("welcome.txt", (bucket) => `${bucket}-welcome.txt`);
    const { api } = await renderWithMockApi({
      config: { connections: [connectionWithPins(["example-backups", "logs"])] },
      api: {
        listBuckets: vi.fn<BuckyApi["listBuckets"]>(async () => [exampleBackups]),
        listPrefix,
      },
    });
    const user = userEvent.setup();
    await screen.findByText("example-backups-welcome.txt");
    vi.mocked(api.updateConnection).mockClear();
    vi.mocked(api.updateTab).mockClear();
    listPrefix.mockClear();

    await chooseSidebarBucketAction(user, "Add manual bucket");
    await user.type(screen.getByLabelText(manualBucketInputName), "logs");
    await user.click(screen.getByRole("button", { name: "Save and open manual bucket" }));

    expect(api.updateConnection).not.toHaveBeenCalled();
    expect(await screen.findByLabelText("Open bucket logs")).toBeInTheDocument();
    await expectLastListPrefix(listPrefix, "logs");
    expect(await screen.findByText("logs-welcome.txt")).toBeInTheDocument();
  });

  it("pins a manual bucket without opening it", async () => {
    const { api } = await renderWithMockApi({
      api: {
        listBuckets: vi.fn<BuckyApi["listBuckets"]>(async () => [
          exampleBackups,
          pinnedBucket("logs"),
        ]),
      },
    });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.listPrefix).mockClear();

    await chooseSidebarBucketAction(user, "Add manual bucket");
    expect(screen.getByRole("button", { name: "Save manual bucket" })).toBeDisabled();
    await user.type(screen.getByLabelText(manualBucketInputName), "s3://logs/archive/");
    await user.click(screen.getByRole("button", { name: "Save manual bucket" }));

    await waitFor(() =>
      expect(api.updateConnection).toHaveBeenCalledWith({
        id: connectionId,
        pinnedBuckets: ["example-backups", "logs"],
      }),
    );
    expect(await screen.findByLabelText("Open bucket logs")).toBeInTheDocument();
    expect(await screen.findByText("Pinned bucket logs for this connection.")).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Bucket actions" })).toHaveFocus(),
    );
    expect(api.listPrefix).not.toHaveBeenCalled();
  });

  it("opens a manually pinned bucket from the keyboard", async () => {
    const listPrefix = listPrefixReturning("readme.txt");
    const { api } = await renderWithMockApi({
      api: {
        listBuckets: vi.fn<BuckyApi["listBuckets"]>(async () => [
          exampleBackups,
          pinnedBucket("datasets"),
        ]),
        listPrefix,
      },
    });
    const user = userEvent.setup();

    await fillManualBucketName(user, "s3://datasets/folder/file.txt");
    await user.keyboard("{Enter}");

    await waitFor(() =>
      expect(api.updateConnection).toHaveBeenCalledWith({
        id: connectionId,
        pinnedBuckets: ["example-backups", "datasets"],
      }),
    );
    await expectLastListPrefix(listPrefix, "datasets");
    expect(screen.queryByRole("dialog", { name: manualBucketHeadingName })).not.toBeInTheDocument();
    expect(await screen.findByText("readme.txt")).toBeInTheDocument();
  });

  it("blocks manual bucket names that decode to path-shaped S3 URI segments", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("manifest.json");

    const dialog = await fillManualBucketName(user, "s3://reports%2Farchive/path");

    expect(within(dialog).getByRole("button", { name: "Save manual bucket" })).toBeDisabled();
    expect(
      within(dialog).getByRole("button", { name: "Save and open manual bucket" }),
    ).toBeDisabled();
    expect(api.updateConnection).not.toHaveBeenCalled();
  });

  it("opens the manual bucket dialog from the command palette", async () => {
    await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("manifest.json");

    await openManualBucketFromPalette(user);

    expect(
      await screen.findByRole("dialog", { name: manualBucketHeadingName }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "Command palette" })).not.toBeInTheDocument();
  });

  it("restores focus to the pre-palette workspace control after canceling", async () => {
    await renderWithMockApi();
    const user = userEvent.setup();
    const pathInput = await screen.findByRole("textbox", { name: "Path or S3 URI" });
    pathInput.focus();

    await openManualBucketFromPalette(user);
    await user.click(await screen.findByRole("button", { name: "Cancel" }));

    await waitFor(() => expect(pathInput).toHaveFocus());
  });

  it("uses a stable workspace fallback when the palette opened from the document body", async () => {
    await renderWithMockApi();
    const user = userEvent.setup();
    document.body.focus();

    await openManualBucketFromPalette(user);
    await user.keyboard("{Escape}");

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Bucket actions" })).toHaveFocus(),
    );
    expect(document.activeElement).not.toBe(document.body);
  });

  it("surfaces manual bucket save failures without closing the dialog", async () => {
    const { api } = await renderWithMockApi({
      api: {
        updateConnection: vi.fn<BuckyApi["updateConnection"]>(async () => {
          throw new Error("Config file is read-only.");
        }),
      },
    });
    const user = userEvent.setup();
    const unhandled = trackUnhandledRejections();
    try {
      await screen.findByText("manifest.json");
      vi.mocked(api.listBuckets).mockClear();

      const dialog = await fillManualBucketName(user, "logs");
      await user.click(within(dialog).getByRole("button", { name: "Save and open manual bucket" }));

      await waitFor(() =>
        expect(api.updateConnection).toHaveBeenCalledWith({
          id: connectionId,
          pinnedBuckets: ["example-backups", "logs"],
        }),
      );
      const alert = await within(dialog).findByRole("alert", { name: "Action failed" });
      expect(alert).toHaveTextContent("Manual bucket save failed: Config file is read-only.");
      expect(
        within(dialog).getByRole("heading", { name: manualBucketHeadingName }),
      ).toBeInTheDocument();
      expect(within(dialog).getByLabelText(manualBucketInputName)).toHaveValue("logs");
      expect(api.listBuckets).not.toHaveBeenCalled();
      await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
      await waitFor(() =>
        expect(screen.getByRole("button", { name: "Bucket actions" })).toHaveFocus(),
      );
      await nextTick();
      expect(unhandled.reasons).toEqual([]);
    } finally {
      unhandled.stop();
    }
  });

  it("clears a previous failure while a retry is pending", async () => {
    const { api } = await renderWithMockApi();
    const updateConnection = vi.mocked(api.updateConnection);
    const defaultUpdateConnection = updateConnection.getMockImplementation();
    if (!defaultUpdateConnection) {
      throw new Error("Expected the app test API to provide an updateConnection implementation.");
    }
    const retryGate = Promise.withResolvers<void>();
    updateConnection
      .mockRejectedValueOnce(new Error("Config file is read-only."))
      .mockImplementationOnce(async (input) => {
        await retryGate.promise;
        return defaultUpdateConnection(input);
      });
    const user = userEvent.setup();

    const dialog = await fillManualBucketName(user, "logs");
    const save = within(dialog).getByRole("button", { name: "Save manual bucket" });
    await user.click(save);
    expect(await within(dialog).findByRole("alert", { name: "Action failed" })).toBeInTheDocument();

    await user.click(save);

    expect(within(dialog).queryByRole("alert", { name: "Action failed" })).not.toBeInTheDocument();
    expect(within(dialog).getByLabelText(manualBucketInputName)).toBeDisabled();

    retryGate.resolve();
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: manualBucketHeadingName }),
      ).not.toBeInTheDocument(),
    );
  });

  it("closes manual bucket dialogs without saving", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.updateConnection).mockClear();

    const dialog = await fillManualBucketName(user, "logs");
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));

    expect(
      screen.queryByRole("heading", { name: manualBucketHeadingName }),
    ).not.toBeInTheDocument();
    expect(api.updateConnection).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Bucket actions" })).toHaveFocus(),
    );

    const reopenedDialog = await openManualBucketDialog(user);
    const reopenedInput = within(reopenedDialog).getByLabelText(manualBucketInputName);
    await waitFor(() => expect(reopenedInput).toHaveFocus());
    expect(reopenedInput).toHaveValue("");
  });

  it("keeps manual bucket saves when save-and-open navigation persistence fails", async () => {
    const { api } = await renderWithMockApi({
      api: { listBuckets: vi.fn<BuckyApi["listBuckets"]>(async () => [exampleBackups]) },
    });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.updateTab).mockRejectedValueOnce(new Error("State store unavailable."));
    vi.mocked(api.listPrefix).mockClear();
    const unhandled = trackUnhandledRejections();
    try {
      await saveAndOpenManualBucket(user, "logs");

      await waitFor(() =>
        expect(api.updateConnection).toHaveBeenCalledWith({
          id: connectionId,
          pinnedBuckets: ["example-backups", "logs"],
        }),
      );
      await waitFor(() =>
        expect(
          screen.getAllByText(
            "Bucket selection failed: State store unavailable. Select the bucket again to retry.",
          ).length,
        ).toBeGreaterThan(0),
      );
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({ bucket: "logs", prefix: "" }),
      );
      expect(
        screen.queryByRole("dialog", { name: manualBucketHeadingName }),
      ).not.toBeInTheDocument();
      expect(screen.queryByText("Manual bucket save failed: State store unavailable.")).toBeNull();
      expect(await screen.findByLabelText("Open bucket logs")).toBeInTheDocument();
      expect(screen.getByText("manifest.json")).toBeInTheDocument();
      expect(api.listPrefix).not.toHaveBeenCalled();
      await nextTick();
      expect(unhandled.reasons).toEqual([]);
    } finally {
      unhandled.stop();
    }
  });

  it("does not open already pinned manual buckets after active tab changes during bucket refresh", async () => {
    const snapshotPush = captureSnapshotPush();
    const bucketRefresh = Promise.withResolvers<BucketSummary[]>();
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const listBuckets = vi
      .fn<BuckyApi["listBuckets"]>()
      .mockResolvedValueOnce([exampleBackups])
      .mockImplementationOnce(() => bucketRefresh.promise);
    const { api } = await renderWithMockApi({
      appState: initialState,
      config: {
        connections: [connectionWithPins(["example-backups", "logs"], initialState)],
      },
      api: { listBuckets, onSnapshotChanged: snapshotPush.onSnapshotChanged },
    });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    await waitFor(() => expect(api.updateTab).toHaveBeenCalled());
    await waitFor(() => expect(listBuckets).toHaveBeenCalledWith(connectionId));
    vi.mocked(api.updateConnection).mockClear();
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.listPrefix).mockClear();
    listBuckets.mockClear();

    await saveAndOpenManualBucket(user, "logs");

    expect(api.updateConnection).not.toHaveBeenCalled();
    await waitFor(() => expect(listBuckets).toHaveBeenCalledWith(connectionId));
    await snapshotPush.push(switchedSnapshot);
    await act(async () => {
      bucketRefresh.resolve([exampleBackups, pinnedBucket("logs", "verified")]);
      await bucketRefresh.promise;
    });

    expect(await screen.findByText(staleManualBucketStatus)).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: manualBucketHeadingName })).toBeNull();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
    expect(api.updateTab).not.toHaveBeenCalled();
    expect(api.listPrefix).not.toHaveBeenCalled();
  });

  it("does not open manual buckets after active tab changes during save", async () => {
    const snapshotPush = captureSnapshotPush();
    const updateConnection = Promise.withResolvers<RendererSnapshot>();
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        updateConnection: vi.fn<BuckyApi["updateConnection"]>(() => updateConnection.promise),
        onSnapshotChanged: snapshotPush.onSnapshotChanged,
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
    await snapshotPush.push(switchedSnapshot);
    await act(async () => {
      updateConnection.resolve(switchedSnapshot);
      await updateConnection.promise;
    });

    expect(await screen.findByText(staleManualBucketStatus)).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: manualBucketHeadingName })).toBeNull();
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
        updateConnection: vi.fn<BuckyApi["updateConnection"]>(async () => staleSnapshot),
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
    expect(await screen.findByText(staleManualBucketStatus)).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: manualBucketHeadingName })).toBeNull();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("");
    expect(api.updateTab).not.toHaveBeenCalled();
    expect(api.listPrefix).not.toHaveBeenCalled();
    expect(api.listBuckets).not.toHaveBeenCalled();
  });
});

function pinnedBucket(name: string, status: BucketSummary["status"] = "unverified"): BucketSummary {
  return { name, status, manuallyPinned: true };
}

function connectionWithPins(pinnedBuckets: string[], state = makeState()) {
  return { ...makeSnapshot(state).config.connections[0]!, pinnedBuckets };
}

function listPrefixReturning(key: string, displayName: (bucket: string) => string = () => key) {
  return vi.fn<BuckyApi["listPrefix"]>(async (request) => ({
    bucket: request.bucket,
    prefix: request.prefix,
    rows: [
      {
        id: `object:${request.bucket}/${key}`,
        type: "object" as const,
        key,
        displayName: displayName(request.bucket),
        size: 18,
      },
    ],
    isTruncated: false,
    loadedCount: 1,
    statusMessage: "End of prefix.",
  }));
}

async function expectLastListPrefix(
  listPrefix: ReturnType<typeof listPrefixReturning>,
  bucket: string,
): Promise<void> {
  await waitFor(() =>
    expect(listPrefix).toHaveBeenLastCalledWith(
      expect.objectContaining({ connectionId, bucket, prefix: "" }),
    ),
  );
}

async function openManualBucketFromPalette(user: UserEvent): Promise<void> {
  await user.keyboard("{Control>}k{/Control}");
  await user.type(screen.getByRole("combobox", { name: "Command palette" }), "manual");
  await user.click(screen.getByRole("option", { name: "Add Manual Bucket" }));
}

function captureSnapshotPush() {
  let callback: ((snapshot: RendererSnapshot) => void) | undefined;
  return {
    onSnapshotChanged: vi.fn<BuckyApi["onSnapshotChanged"]>((next) => {
      callback = next;
      return () => undefined;
    }),
    async push(snapshot: RendererSnapshot): Promise<void> {
      await waitFor(() => expect(callback).toBeDefined());
      act(() => {
        callback?.(snapshot);
      });
    },
  };
}

function trackUnhandledRejections() {
  const reasons: unknown[] = [];
  const onUnhandled = (reason: unknown): void => {
    reasons.push(reason);
  };
  process.on("unhandledRejection", onUnhandled);
  return {
    reasons,
    stop(): void {
      process.off("unhandledRejection", onUnhandled);
    },
  };
}
