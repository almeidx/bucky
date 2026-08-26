/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import { makeObjectRow } from "../../../../../shared/modelObjectRows.js";
import { installAppTestHooks, renderWithMockApi } from "../../../test/appTestHarness.js";

describe("object list bulk folder-size flow", () => {
  installAppTestHooks();

  it("calculates every selected prefix and sorts the resulting folder sizes", async () => {
    const calculateFolderSize = vi.fn<BuckyApi["calculateFolderSize"]>(async (input) => ({
      bucket: input.bucket,
      prefix: input.prefix,
      objectCount: 1,
      totalBytes: input.prefix === "large/" ? 900 : 100,
    }));
    const { api } = await renderWithMockApi({
      api: {
        calculateFolderSize,
        listPrefix: vi.fn(async () => ({
          bucket: "example-backups",
          prefix: "",
          rows: [
            makeObjectRow({ key: "large/", prefix: "", type: "prefix" }),
            makeObjectRow({ key: "small/", prefix: "", type: "prefix" }),
            makeObjectRow({ key: "manifest.json", prefix: "", type: "object", size: 300 }),
          ],
          isTruncated: false,
          loadedCount: 3,
          statusMessage: "End of prefix.",
        })),
      },
    });
    const user = userEvent.setup();

    await screen.findByText("manifest.json");
    screen.getByLabelText("Object list").focus();
    await user.keyboard("{Control>}a{/Control}");
    expect(await screen.findByRole("heading", { name: "3 selected" })).toBeInTheDocument();

    fireEvent.contextMenu(screen.getByText("large"), { clientX: 96, clientY: 128 });
    const menu = await screen.findByRole("menu", { name: "Selection actions" });
    await user.click(within(menu).getByRole("menuitem", { name: "Calculate Folder Size" }));

    await waitFor(() => {
      expect(calculateFolderSize.mock.calls.map(([input]) => input.prefix)).toEqual([
        "large/",
        "small/",
      ]);
      expect(within(screen.getByText("large").closest("tr")!).getByText("900 B")).toBeVisible();
      expect(within(screen.getByText("small").closest("tr")!).getByText("100 B")).toBeVisible();
    });

    vi.mocked(api.updateTab).mockClear();
    await user.click(screen.getByRole("button", { name: "Sort by Size, ascending" }));

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({ sort: { column: "size", direction: "asc", complete: true } }),
      ),
    );
    const small = screen.getByText("small");
    const large = screen.getByText("large");
    expect(small.compareDocumentPosition(large) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
