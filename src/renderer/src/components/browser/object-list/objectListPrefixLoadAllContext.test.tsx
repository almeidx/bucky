/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import { installAppTestHooks, renderWithMockApi } from "../../../test/appTestHarness.js";

describe("object list prefix load-all context integration", () => {
  installAppTestHooks();

  it("loads every page before applying a complete sort on partial prefixes", async () => {
    const listPrefix = vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => {
      if (request.continuationToken) {
        return {
          bucket: "example-backups",
          prefix: "",
          rows: [
            {
              id: "object:z-final.bin",
              type: "object" as const,
              key: "z-final.bin",
              displayName: "z-final.bin",
              size: 10,
            },
          ],
          isTruncated: false,
          loadedCount: 4,
          statusMessage: "End of prefix.",
        };
      }
      return {
        bucket: "example-backups",
        prefix: "",
        rows: [
          {
            id: "object:b.bin",
            type: "object" as const,
            key: "b.bin",
            displayName: "b.bin",
            size: 2,
          },
          {
            id: "object:a.bin",
            type: "object" as const,
            key: "a.bin",
            displayName: "a.bin",
            size: 1,
          },
        ],
        continuationToken: "page-2",
        isTruncated: true,
        loadedCount: 2,
        statusMessage: "Loaded first page.",
      };
    });
    const { api } = await renderWithMockApi({ api: { listPrefix } });
    const user = userEvent.setup();

    await screen.findByText("b.bin");
    vi.mocked(api.updateTab).mockClear();

    await user.click(screen.getByRole("button", { name: "Sort by size" }));
    expect(await screen.findByText("Load All and Sort")).toBeInTheDocument();
    expect(api.updateTab).not.toHaveBeenCalledWith(
      expect.objectContaining({ sort: expect.anything() }),
    );

    await user.click(screen.getByRole("button", { name: "Load all and sort" }));

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          sort: { column: "size", direction: "asc", complete: true },
        }),
      ),
    );
    expect(listPrefix).toHaveBeenLastCalledWith(
      expect.objectContaining({ continuationToken: "page-2" }),
    );
  });
});
