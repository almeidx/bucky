/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import { chooseSidebarBucketAction } from "../../components/chrome/sidebarBucketActionsTestHelpers.js";
import {
  connectionId,
  installAppTestHooks,
  makeSnapshot,
  makeState,
  renderWithMockApi,
} from "../../test/appTestHarness.js";

describe("manual bucket sidebar open flow", () => {
  installAppTestHooks();

  it("pins a manual bucket from the sidebar and opens it", async () => {
    const listBuckets = vi
      .fn()
      .mockResolvedValueOnce([
        { name: "example-backups", status: "verified" as const, manuallyPinned: false },
      ])
      .mockResolvedValueOnce([
        { name: "example-backups", status: "verified" as const, manuallyPinned: false },
        { name: "reports", status: "verified" as const, manuallyPinned: true },
      ]);
    const listPrefix = vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => ({
      bucket: request.bucket,
      prefix: request.prefix,
      rows: [
        {
          id: `object:${request.bucket}/welcome.txt`,
          type: "object" as const,
          key: "welcome.txt",
          displayName: "welcome.txt",
          size: 18,
        },
      ],
      isTruncated: false,
      loadedCount: 1,
      statusMessage: "End of prefix.",
    }));
    const { api } = await renderWithMockApi({ api: { listBuckets, listPrefix } });
    const user = userEvent.setup();

    await chooseSidebarBucketAction(user, "Add manual bucket");
    await user.type(screen.getByLabelText("Bucket name"), "s3://reports/archive/2026.csv");
    await user.click(screen.getByRole("button", { name: "Save and open manual bucket" }));

    await waitFor(() =>
      expect(api.updateConnection).toHaveBeenCalledWith({
        id: connectionId,
        pinnedBuckets: ["example-backups", "reports"],
      }),
    );
    expect(await screen.findByLabelText("Open bucket reports")).toBeInTheDocument();
    await waitFor(() => expect(listBuckets).toHaveBeenLastCalledWith(connectionId));
    await waitFor(() =>
      expect(listPrefix).toHaveBeenLastCalledWith(
        expect.objectContaining({
          connectionId,
          bucket: "reports",
          prefix: "",
        }),
      ),
    );
    expect(await screen.findByText("welcome.txt")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText("Object list")).toHaveFocus());
  });

  it("opens an already pinned manual bucket without rewriting connection config", async () => {
    const baseConnection = makeSnapshot(makeState()).config.connections[0]!;
    const listBuckets = vi.fn(async () => [
      { name: "example-backups", status: "verified" as const, manuallyPinned: false },
    ]);
    const listPrefix = vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => ({
      bucket: request.bucket,
      prefix: request.prefix,
      rows: [
        {
          id: `object:${request.bucket}/welcome.txt`,
          type: "object" as const,
          key: "welcome.txt",
          displayName: `${request.bucket}-welcome.txt`,
          size: 18,
        },
      ],
      isTruncated: false,
      loadedCount: 1,
      statusMessage: "End of prefix.",
    }));
    const { api } = await renderWithMockApi({
      config: {
        connections: [
          {
            ...baseConnection,
            pinnedBuckets: ["example-backups", "logs"],
          },
        ],
      },
      api: { listBuckets, listPrefix },
    });
    const user = userEvent.setup();
    await screen.findByText("example-backups-welcome.txt");
    vi.mocked(api.updateConnection).mockClear();
    vi.mocked(api.updateTab).mockClear();
    listPrefix.mockClear();

    await chooseSidebarBucketAction(user, "Add manual bucket");
    await user.type(screen.getByLabelText("Bucket name"), "logs");
    await user.click(screen.getByRole("button", { name: "Save and open manual bucket" }));

    expect(api.updateConnection).not.toHaveBeenCalled();
    expect(await screen.findByLabelText("Open bucket logs")).toBeInTheDocument();
    await waitFor(() =>
      expect(listPrefix).toHaveBeenLastCalledWith(
        expect.objectContaining({
          connectionId,
          bucket: "logs",
          prefix: "",
        }),
      ),
    );
    expect(await screen.findByText("logs-welcome.txt")).toBeInTheDocument();
  });
});
