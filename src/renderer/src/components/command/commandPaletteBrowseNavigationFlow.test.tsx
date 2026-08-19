/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type { ConnectionId, RendererSnapshot } from "../../../../shared/types.js";
import {
  installAppTestHooks,
  makeSnapshot,
  makeState,
  renderWithMockApi,
} from "../../test/appTestHarness.js";

describe("command palette browse navigation flow", () => {
  installAppTestHooks();

  it("uses the command palette to switch connections, open buckets, and jump paths", async () => {
    const backupConnectionId = "conn_backup" as ConnectionId;
    const baseConnection = makeSnapshot(makeState()).config.connections[0]!;
    const connections: RendererSnapshot["config"]["connections"] = [
      baseConnection,
      {
        ...baseConnection,
        id: backupConnectionId,
        displayName: "Backblaze",
        provider: "backblaze-b2",
        endpoint: "https://s3.us-west-004.backblazeb2.com",
        region: "us-west-004",
        maskedAccessKeyId: "B2...TEST",
      },
    ];
    const listBuckets = vi.fn(async (id: ConnectionId) =>
      id === backupConnectionId
        ? [{ name: "archive", status: "verified" as const, manuallyPinned: false }]
        : [{ name: "example-backups", status: "verified" as const, manuallyPinned: false }],
    );
    const listPrefix = vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => ({
      bucket: request.bucket,
      prefix: request.prefix,
      rows: [
        {
          id: `object:${request.bucket}.json`,
          type: "object" as const,
          key: `${request.bucket}.json`,
          displayName: `${request.bucket}.json`,
          size: 10,
        },
      ],
      isTruncated: false,
      loadedCount: 1,
      statusMessage: "End of prefix.",
    }));
    const directJump = vi.fn(async (_connectionId: ConnectionId, bucket: string, path: string) => ({
      bucket,
      prefix: path,
      treatedAs: "prefix" as const,
      rows: {
        bucket,
        prefix: path,
        rows: [
          {
            id: "object:logs/report.csv",
            type: "object" as const,
            key: "logs/report.csv",
            displayName: "report.csv",
            size: 42,
          },
        ],
        isTruncated: false,
        loadedCount: 1,
        statusMessage: "End of prefix.",
      },
    }));
    const { api } = await renderWithMockApi({
      config: { connections },
      api: { directJump, listBuckets, listPrefix },
    });
    const user = userEvent.setup();

    await screen.findByText("example-backups.json");
    const pathInput = screen.getByLabelText("Path or S3 URI");
    vi.mocked(api.updateTab).mockClear();
    listBuckets.mockClear();
    pathInput.focus();
    await user.keyboard("{Control>}k{/Control}");
    const currentConnection = screen.getByRole("option", { name: "AWS" });
    expect(currentConnection).toHaveAttribute("aria-current", "true");
    expect(currentConnection).toHaveAttribute("data-checked", "true");
    expect(currentConnection).toHaveAccessibleDescription("AWS S3 · us-east-1 · AKIA...TEST");
    await user.click(currentConnection);

    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Command palette" })).not.toBeInTheDocument(),
    );
    expect(api.updateTab).not.toHaveBeenCalled();
    expect(listBuckets).not.toHaveBeenCalled();
    expect(screen.getByText("example-backups.json")).toBeInTheDocument();
    expect(pathInput).toHaveFocus();

    await user.keyboard("{Control>}k{/Control}");
    const backblaze = screen.getByRole("option", { name: "Backblaze" });
    expect(backblaze).toHaveAccessibleDescription("Backblaze B2 S3 · us-west-004 · B2...TEST");
    await user.click(backblaze);

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          bucket: undefined,
          connectionId: backupConnectionId,
          prefix: "",
        }),
      ),
    );
    await waitFor(() => expect(listBuckets).toHaveBeenLastCalledWith(backupConnectionId));
    expect(pathInput).toHaveFocus();
    expect(await screen.findByLabelText("Open bucket archive")).toBeInTheDocument();

    await user.keyboard("{Control>}k{/Control}");
    await user.type(screen.getByRole("combobox", { name: "Command palette" }), "archive");
    await user.click(screen.getByRole("option", { name: "Open Bucket: archive" }));

    await waitFor(() =>
      expect(listPrefix).toHaveBeenLastCalledWith(
        expect.objectContaining({
          connectionId: backupConnectionId,
          bucket: "archive",
          prefix: "",
        }),
      ),
    );
    expect(await screen.findByText("archive.json")).toBeInTheDocument();

    await user.keyboard("{Control>}k{/Control}");
    const currentBucket = screen.getByRole("option", { name: "Open Bucket: archive" });
    expect(currentBucket).toHaveAttribute("aria-current", "true");
    expect(currentBucket).toHaveAttribute("data-checked", "true");
    await user.type(screen.getByRole("combobox", { name: "Command palette" }), "logs/");
    await user.keyboard("{Enter}");

    await waitFor(() =>
      expect(directJump).toHaveBeenCalledWith(backupConnectionId, "archive", "logs/"),
    );
    expect(await screen.findByText("report.csv")).toBeInTheDocument();
  });
});
