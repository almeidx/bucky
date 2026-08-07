/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { installAppTestHooks, renderWithMockApi } from "../../../../test/appTestHarness.js";
import { expectStartedDelete } from "./objectDeleteFlowTestHelpers.js";

describe("optimistic delete selection persistence failure flow", () => {
  installAppTestHooks();

  it("keeps optimistic delete rows removed when selection cleanup persistence fails", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("manifest.json");

    const objectList = screen.getByLabelText("Object list");
    objectList.focus();
    await user.keyboard("{ArrowDown}");
    await user.keyboard("{ArrowDown}");
    await user.keyboard("{Shift>}{ArrowDown}{/Shift}");
    expect(await screen.findByRole("heading", { name: "2 selected" })).toBeInTheDocument();

    await user.click(screen.getByLabelText("Delete"));
    expect(await screen.findByText("Delete 2 selected objects?")).toBeInTheDocument();
    const dialog = await screen.findByRole("alertdialog", { name: "Delete" });
    vi.mocked(api.updateTab).mockRejectedValueOnce(new Error("State store unavailable."));
    await user.click(within(dialog).getByLabelText("Confirm delete"));

    await expectStartedDelete(api, ["manifest.json", "README.md"], []);
    expect(api.startDelete).toHaveBeenCalledOnce();
    await waitFor(() =>
      expect(
        within(objectList).queryByRole("rowheader", { name: "manifest.json" }),
      ).not.toBeInTheDocument(),
    );
    expect(within(objectList).queryByRole("rowheader", { name: "README.md" })).toBeNull();
    expect(
      await screen.findByText(
        "Delete queued, but selection cleanup failed: State store unavailable.",
      ),
    ).toBeInTheDocument();
    expect(api.updateTab).toHaveBeenLastCalledWith(
      expect.objectContaining({
        selectedKeys: [],
        selectedRowIds: [],
      }),
    );
  });
});
