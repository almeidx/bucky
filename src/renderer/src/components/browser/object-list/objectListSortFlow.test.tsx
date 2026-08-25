/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { installAppTestHooks, nextTick, renderWithMockApi } from "../../../test/appTestHarness.js";

describe("object list sort flow", () => {
  installAppTestHooks();

  it("sorts complete prefixes immediately and toggles direction", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();

    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.listPrefix).mockClear();

    await user.click(screen.getByRole("button", { name: "Sort by Size, ascending" }));

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({ sort: { column: "size", direction: "asc", complete: true } }),
      ),
    );
    expect(screen.queryByText("Load All and Sort")).not.toBeInTheDocument();
    expect(api.listPrefix).not.toHaveBeenCalled();
    const readme = screen.getByText("README.md");
    const manifest = screen.getByText("manifest.json");
    expect(
      readme.compareDocumentPosition(manifest) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "Sort by Size, descending" }));

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({ sort: { column: "size", direction: "desc", complete: true } }),
      ),
    );
    const descendingManifest = screen.getByText("manifest.json");
    const descendingReadme = screen.getByText("README.md");
    expect(
      descendingManifest.compareDocumentPosition(descendingReadme) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(api.listPrefix).not.toHaveBeenCalled();
  });

  it("surfaces sort persistence failures without unhandled rejection", async () => {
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
      await user.click(screen.getByRole("button", { name: "Sort by Size, ascending" }));

      await waitFor(() =>
        expect(api.updateTab).toHaveBeenLastCalledWith(
          expect.objectContaining({ sort: { column: "size", direction: "asc", complete: true } }),
        ),
      );
      expect(
        screen.getAllByText("Sort update failed: State store unavailable.").length,
      ).toBeGreaterThan(0);
      const sizeHeader = within(screen.getByRole("grid", { name: "Object list" })).getByRole(
        "columnheader",
        { name: "Size" },
      );
      expect(sizeHeader).not.toHaveAttribute("aria-sort");
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("clears restored sort when jumping to a different partial prefix", async () => {
    const directJump = vi.fn(async () => ({
      bucket: "example-backups",
      prefix: "logs/",
      treatedAs: "prefix" as const,
      rows: {
        bucket: "example-backups",
        prefix: "logs/",
        rows: [
          {
            id: "object:logs/small.bin",
            type: "object" as const,
            key: "logs/small.bin",
            displayName: "small.bin",
            size: 1,
          },
          {
            id: "object:logs/large.bin",
            type: "object" as const,
            key: "logs/large.bin",
            displayName: "large.bin",
            size: 9,
          },
        ],
        continuationToken: "page-2",
        isTruncated: true,
        loadedCount: 2,
        statusMessage: "Loaded first page.",
      },
    }));
    const { api } = await renderWithMockApi({
      state: {
        sort: { column: "size", direction: "desc", complete: true },
      },
      api: { directJump },
    });
    const user = userEvent.setup();

    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();

    await user.type(screen.getByLabelText("Path or S3 URI"), "logs/{Enter}");

    await waitFor(() => {
      const lastCall = vi.mocked(api.updateTab).mock.lastCall;
      expect(lastCall?.[0]).toEqual(expect.objectContaining({ prefix: "logs/" }));
      expect(lastCall?.[0].sort).toBeUndefined();
    });
    const small = await screen.findByText("small.bin");
    const large = await screen.findByText("large.bin");
    expect(small.compareDocumentPosition(large) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
