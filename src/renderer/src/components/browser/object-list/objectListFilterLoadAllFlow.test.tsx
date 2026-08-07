/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import { installAppTestHooks, renderWithMockApi } from "../../../test/appTestHarness.js";

describe("object list filter load-all flow", () => {
  installAppTestHooks();

  it("gates partial-prefix filtering behind an explicit load-all action", async () => {
    const listPrefix = vi.fn<BuckyApi["listPrefix"]>(async (request) => {
      if (request.continuationToken) {
        return {
          bucket: "example-backups",
          prefix: "",
          rows: [
            {
              id: "object:readme-archive.md",
              type: "object",
              key: "readme-archive.md",
              displayName: "readme-archive.md",
              size: 42,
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
            id: "prefix:configs/",
            type: "prefix",
            key: "configs/",
            displayName: "configs",
          },
          {
            id: "object:manifest.json",
            type: "object",
            key: "manifest.json",
            displayName: "manifest.json",
            size: 3481,
          },
          {
            id: "object:README.md",
            type: "object",
            key: "README.md",
            displayName: "README.md",
            size: 1200,
          },
        ],
        continuationToken: "page-2",
        isTruncated: true,
        loadedCount: 3,
        statusMessage: "Loaded first page.",
      };
    });
    const { api } = await renderWithMockApi({ api: { listPrefix } });
    const user = userEvent.setup();

    await screen.findByText("manifest.json");
    await user.type(screen.getByLabelText("Toolbar filter loaded rows"), "readme");

    expect(await screen.findByText("Filtering 3 loaded rows; more may exist.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Load all and filter" }));
    const dialog = await screen.findByRole("dialog", { name: "Load All and Filter" });
    expect(dialog).toBeInTheDocument();
    expect(screen.getByText(/LIST requests/u)).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Load all and filter" }));

    await waitFor(() =>
      expect(listPrefix).toHaveBeenLastCalledWith(
        expect.objectContaining({
          bucket: "example-backups",
          continuationToken: "page-2",
          prefix: "",
        }),
      ),
    );
    expect(await screen.findByText("Filtering all 4 rows")).toBeInTheDocument();
    expect(screen.getByText("readme-archive.md")).toBeInTheDocument();
    expect(screen.queryByText("manifest.json")).not.toBeInTheDocument();
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({ filterText: "readme" }),
      ),
    );
  });
});
