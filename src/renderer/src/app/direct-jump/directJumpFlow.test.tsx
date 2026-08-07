/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import {
  connectionId,
  deferred,
  installAppTestHooks,
  renderWithMockApi,
} from "../../test/appTestHarness.js";

describe("direct jump flow", () => {
  installAppTestHooks();

  it("submits direct S3 path jumps through the path bar", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("manifest.json");

    await user.type(screen.getByLabelText("Path or S3 URI"), "configs/{Enter}");

    await waitFor(() =>
      expect(api.directJump).toHaveBeenCalledWith(connectionId, "example-backups", "configs/"),
    );
    expect(api.updateTab).toHaveBeenLastCalledWith(
      expect.objectContaining({ prefix: "configs/", selectedKeys: [] }),
    );
  });

  it("handles direct path jumps that resolve without listing rows", async () => {
    const directJump = vi.fn(async () => ({
      bucket: "example-backups",
      prefix: "configs/",
      treatedAs: "prefix" as const,
    }));
    const { api } = await renderWithMockApi({ api: { directJump } });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();

    const pathInput = screen.getByLabelText("Path or S3 URI");
    await user.clear(pathInput);
    await user.type(pathInput, "configs/{Enter}");

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          bucket: "example-backups",
          prefix: "configs/",
          selectedKeys: [],
          selectedRowIds: [],
          loaded: true,
        }),
      ),
    );
    expect(await screen.findByText("Path resolved.")).toBeInTheDocument();
    expect(screen.getByText("manifest.json")).toBeInTheDocument();
  });

  it("shows a resolving status while direct path jumps are running", async () => {
    const gate = deferred<Awaited<ReturnType<BuckyApi["directJump"]>>>();
    const directJump = vi.fn(() => gate.promise);
    const { api } = await renderWithMockApi({ api: { directJump } });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");

    await user.type(screen.getByLabelText("Path or S3 URI"), "configs/{Enter}");

    expect(await screen.findByText("Resolving path.")).toBeInTheDocument();

    gate.resolve({
      bucket: "example-backups",
      prefix: "configs/",
      treatedAs: "prefix",
      rows: {
        bucket: "example-backups",
        prefix: "configs/",
        rows: [
          {
            id: "object:configs/app.json",
            type: "object" as const,
            key: "configs/app.json",
            displayName: "app.json",
            size: 100,
          },
        ],
        isTruncated: false,
        loadedCount: 1,
        statusMessage: "End of prefix.",
      },
    });

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({ prefix: "configs/" }),
      ),
    );
    expect(await screen.findByText("app.json")).toBeInTheDocument();
  });
});
