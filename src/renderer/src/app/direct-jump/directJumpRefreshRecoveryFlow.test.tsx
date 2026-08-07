/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import { deferred, installAppTestHooks, renderWithMockApi } from "../../test/appTestHarness.js";

describe("direct jump refresh recovery flow", () => {
  installAppTestHooks();

  it("ignores stale prefix refresh responses after a direct path jump", async () => {
    type ListPrefixResult = Awaited<ReturnType<BuckyApi["listPrefix"]>>;
    const refreshGate = deferred<ListPrefixResult>();
    const directJump = vi.fn(async () => ({
      bucket: "example-backups",
      prefix: "logs/",
      treatedAs: "prefix" as const,
      rows: {
        bucket: "example-backups",
        prefix: "logs/",
        rows: [
          {
            id: "object:logs/run.log",
            type: "object" as const,
            key: "logs/run.log",
            displayName: "run.log",
            size: 32,
          },
        ],
        isTruncated: false,
        loadedCount: 1,
        statusMessage: "End of prefix.",
      },
    }));
    const { api } = await renderWithMockApi({ api: { directJump } });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.listPrefix).mockClear();
    vi.mocked(api.listPrefix).mockImplementationOnce(() => refreshGate.promise);
    vi.mocked(api.updateTab).mockClear();

    await user.click(screen.getByRole("button", { name: "Refresh" }));
    await waitFor(() => expect(api.listPrefix).toHaveBeenCalledTimes(1));
    await user.type(screen.getByLabelText("Path or S3 URI"), "logs/{Enter}");

    expect(await screen.findByText("run.log")).toBeInTheDocument();
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(expect.objectContaining({ prefix: "logs/" })),
    );
    refreshGate.resolve({
      bucket: "example-backups",
      prefix: "",
      rows: [
        {
          id: "object:stale-refresh.txt",
          type: "object" as const,
          key: "stale-refresh.txt",
          displayName: "stale-refresh.txt",
          size: 99,
        },
      ],
      isTruncated: false,
      loadedCount: 1,
      statusMessage: "Stale refresh complete.",
    });
    await Promise.resolve();

    expect(screen.queryByText("stale-refresh.txt")).not.toBeInTheDocument();
    expect(screen.getByText("run.log")).toBeInTheDocument();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("logs/");
  });
});
