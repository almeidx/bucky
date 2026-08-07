/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import {
  connectionId,
  emitNativeMenuCommand,
  installAppTestHooks,
  renderWithMockApi,
} from "../../test/appTestHarness.js";

describe("command native menu navigation flow", () => {
  installAppTestHooks();

  it("runs browser history commands from the native menu", async () => {
    const listPrefix = vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => ({
      bucket: request.bucket,
      prefix: request.prefix,
      rows: [
        {
          id: `object:${request.prefix}item.txt`,
          type: "object" as const,
          key: `${request.prefix}item.txt`,
          displayName: "item.txt",
          size: 64,
        },
      ],
      isTruncated: false,
      loadedCount: 1,
      statusMessage: `Loaded ${request.prefix || "root"}.`,
    }));
    const { api } = await renderWithMockApi({
      state: {
        prefix: "database/",
        historyBack: [{ connectionId, bucket: "example-backups", prefix: "" }],
        historyForward: [{ connectionId, bucket: "example-backups", prefix: "logs/" }],
      },
      api: { listPrefix },
    });
    await screen.findByText("item.txt");
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenCalledWith(
        expect.objectContaining({ prefix: "database/", loaded: true }),
      ),
    );
    vi.mocked(api.updateTab).mockClear();
    listPrefix.mockClear();

    await emitNativeMenuCommand(api, "back");
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenCalledWith(
        expect.objectContaining({
          prefix: "",
          historyBack: [],
          historyForward: [
            { connectionId, bucket: "example-backups", prefix: "logs/" },
            { connectionId, bucket: "example-backups", prefix: "database/" },
          ],
        }),
      ),
    );
    await waitFor(() =>
      expect(listPrefix).toHaveBeenLastCalledWith(
        expect.objectContaining({ bucket: "example-backups", prefix: "" }),
      ),
    );

    listPrefix.mockClear();
    await emitNativeMenuCommand(api, "forward");
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenCalledWith(
        expect.objectContaining({
          prefix: "database/",
          historyBack: [{ connectionId, bucket: "example-backups", prefix: "" }],
          historyForward: [{ connectionId, bucket: "example-backups", prefix: "logs/" }],
        }),
      ),
    );
    await waitFor(() =>
      expect(listPrefix).toHaveBeenLastCalledWith(
        expect.objectContaining({ bucket: "example-backups", prefix: "database/" }),
      ),
    );

    listPrefix.mockClear();
    await emitNativeMenuCommand(api, "up");
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenCalledWith(
        expect.objectContaining({
          prefix: "",
          historyBack: [
            { connectionId, bucket: "example-backups", prefix: "" },
            { connectionId, bucket: "example-backups", prefix: "database/" },
          ],
          historyForward: [],
        }),
      ),
    );
    await waitFor(() =>
      expect(listPrefix).toHaveBeenLastCalledWith(
        expect.objectContaining({ bucket: "example-backups", prefix: "" }),
      ),
    );
  });
});
