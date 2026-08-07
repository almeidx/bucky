/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import { installAppTestHooks, renderWithMockApi } from "../../../test/appTestHarness.js";
import { multiSelectionObjectRows } from "./objectListSelectionFlowTestHelpers.js";

describe("object list selection inspector summary flow", () => {
  installAppTestHooks();

  it("indicates when additional selected rows are hidden in the inspector", async () => {
    const rows = multiSelectionObjectRows();
    const { api } = await renderWithMockApi({
      api: {
        listPrefix: vi.fn(async (request: Parameters<BuckyApi["listPrefix"]>[0]) => ({
          bucket: request.bucket,
          prefix: request.prefix,
          rows,
          isTruncated: false,
          loadedCount: rows.length,
          statusMessage: "End of prefix.",
        })),
      },
    });
    const user = userEvent.setup();

    await screen.findByText("item-9.txt");
    vi.mocked(api.updateTab).mockClear();
    screen.getByLabelText("Object list").focus();

    await user.keyboard("{Control>}a{/Control}");

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          selectedKeys: rows.map((row) => row.key),
          selectedRowIds: rows.map((row) => row.id),
        }),
      ),
    );
    expect(api.updateTab).toHaveBeenCalledOnce();
    expect(await screen.findByRole("heading", { name: "9 selected" })).toBeInTheDocument();
    const selectedRows = screen.getByLabelText("Selected rows");
    expect(selectedRows).toHaveAttribute("data-slot", "item-group");
    expect(within(selectedRows).getAllByRole("listitem")).toHaveLength(9);
    expect(within(selectedRows).getByText("item-1.txt")).toBeInTheDocument();
    expect(within(selectedRows).getByText("item-8.txt")).toBeInTheDocument();
    expect(within(selectedRows).queryByText("item-9.txt")).not.toBeInTheDocument();
    expect(within(selectedRows).getByText("1 more selected")).toBeInTheDocument();
  });
});
