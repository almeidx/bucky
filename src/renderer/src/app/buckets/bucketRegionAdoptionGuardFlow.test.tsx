/* @vitest-environment jsdom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { ConnectionId, NormalizedError, RendererSnapshot } from "../../../../shared/types.js";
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

describe("bucket region adoption guard flow", () => {
  installAppTestHooks();

  it("does not retry region adoption after the refreshed snapshot switches active tabs", async () => {
    const user = userEvent.setup();
    const regionError: NormalizedError = {
      category: "region-mismatch",
      title: "Bucket region mismatch",
      message: "The bucket appears to live in a different region.",
      hint: "Adopt the detected bucket region when prompted, then retry.",
      correctRegion: "eu-west-1",
    };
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
    const switchedSnapshot = makeSnapshot(
      makeState({
        connectionId: backupConnectionId,
        bucket: undefined,
        loaded: false,
      }),
    );
    switchedSnapshot.config.connections = connections;
    const listPrefix = vi.fn().mockRejectedValueOnce(regionError).mockResolvedValueOnce({
      bucket: "example-backups",
      prefix: "",
      rows: [],
      isTruncated: false,
      loadedCount: 0,
      statusMessage: "End of prefix.",
    });
    const { api } = await renderWithMockApi({
      config: { connections },
      api: {
        listPrefix,
        rememberBucketRegion: vi.fn(async () => switchedSnapshot),
      },
    });

    expect(await screen.findByText(/provider reports eu-west-1/u)).toBeInTheDocument();
    await user.click(screen.getByLabelText("Use detected bucket region"));

    await waitFor(() =>
      expect(api.rememberBucketRegion).toHaveBeenCalledWith(
        connectionId,
        "example-backups",
        "eu-west-1",
      ),
    );
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Bucket Region dialog" })).toBeNull(),
    );
    await nextTick();
    expect(listPrefix).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText("Select connection Archive Account")).toBeInTheDocument();
  });

  it("does not retry region adoption after active tab changes during persistence", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const rememberedRegion = deferred<RendererSnapshot>();
    const user = userEvent.setup();
    const regionError: NormalizedError = {
      category: "region-mismatch",
      title: "Bucket region mismatch",
      message: "The bucket appears to live in a different region.",
      hint: "Adopt the detected bucket region when prompted, then retry.",
      correctRegion: "eu-west-1",
    };
    const initialState = makeState();
    const staleSnapshot = makeSnapshot(initialState);
    staleSnapshot.config.connections = staleSnapshot.config.connections.map((connection) =>
      connection.id === connectionId
        ? {
            ...connection,
            bucketRegions: { ...connection.bucketRegions, "example-backups": "eu-west-1" },
          }
        : connection,
    );
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const listPrefix = vi.fn().mockRejectedValueOnce(regionError).mockResolvedValueOnce({
      bucket: "example-backups",
      prefix: "",
      rows: [],
      isTruncated: false,
      loadedCount: 0,
      statusMessage: "End of prefix.",
    });
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        listPrefix,
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
        rememberBucketRegion: vi.fn(() => rememberedRegion.promise),
      },
    });

    expect(await screen.findByText(/provider reports eu-west-1/u)).toBeInTheDocument();
    await user.click(screen.getByLabelText("Use detected bucket region"));

    await waitFor(() =>
      expect(api.rememberBucketRegion).toHaveBeenCalledWith(
        connectionId,
        "example-backups",
        "eu-west-1",
      ),
    );
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      rememberedRegion.resolve(staleSnapshot);
      await rememberedRegion.promise;
    });

    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Bucket Region dialog" })).toBeNull(),
    );
    await nextTick();
    expect(listPrefix).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
  });
});
