/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../../preload/api.js";
import { makeObjectRow } from "../../../../../../shared/modelObjectRows.js";
import { installAppTestHooks, renderWithMockApi } from "../../../../test/appTestHarness.js";

describe("object operation dialog preview flow", () => {
  installAppTestHooks();

  it("collapses extra overwrite rename targets in the preview", async () => {
    const rows = Array.from({ length: 4 }, (_item, index) => {
      const key = `object-${index + 1}.txt`;
      return makeObjectRow({ key, prefix: "", type: "object", size: index + 1 });
    });
    const { api } = await renderWithMockApi({
      api: {
        listPrefix: vi.fn<BuckyApi["listPrefix"]>(async (request) => ({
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

    await screen.findByText("object-4.txt");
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
    expect(await screen.findByRole("heading", { name: "4 selected" })).toBeInTheDocument();

    await user.keyboard("{Control>}k{/Control}");
    await user.click(screen.getByRole("option", { name: "Rename or Move Selection" }));
    await user.clear(screen.getByLabelText("Destination prefix"));
    await user.type(screen.getByLabelText("Destination prefix"), "archive/");
    await user.selectOptions(screen.getByLabelText("Remote conflict policy"), "overwrite");

    const warning = screen
      .getByText(/Overwrite policy may replace existing destination objects/u)
      .closest('[data-slot="alert"]');
    expect(warning).toBeInstanceOf(HTMLElement);
    expect(warning).toHaveAttribute("role", "alert");
    const warningView = within(warning as HTMLElement);
    expect(warningView.getByText("archive/object-1.txt")).toBeInTheDocument();
    expect(warningView.getByText("archive/object-2.txt")).toBeInTheDocument();
    expect(warningView.getByText("archive/object-3.txt")).toBeInTheDocument();
    expect(warningView.getByText("1 more target(s)")).toBeInTheDocument();
    expect(warningView.queryByText("archive/object-4.txt")).not.toBeInTheDocument();
  });
});
