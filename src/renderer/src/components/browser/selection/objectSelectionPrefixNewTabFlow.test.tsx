/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { installAppTestHooks, renderWithMockApi, tabId } from "../../../test/appTestHarness.js";

describe("object selection prefix new-tab flow", () => {
  installAppTestHooks();

  it("opens folders in new tabs from middle click", async () => {
    const { api } = await renderWithMockApi();
    await screen.findByText("configs");
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.listPrefix).mockClear();
    const row = screen.getByText("configs").closest("tr");
    expect(row).not.toBeNull();

    fireEvent(row!, new MouseEvent("auxclick", { bubbles: true, button: 2, cancelable: true }));
    expect(api.updateTab).not.toHaveBeenCalled();

    fireEvent(row!, new MouseEvent("auxclick", { bubbles: true, button: 1, cancelable: true }));

    await expectFolderTabOpen(api);
  });

  it("opens folders in new tabs from the context menu", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("configs");
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.listPrefix).mockClear();

    fireEvent.contextMenu(screen.getByText("configs"), { clientX: 96, clientY: 128 });

    const menu = await screen.findByRole("menu", { name: "Selection actions" });
    await user.click(within(menu).getByRole("menuitem", { name: "Open in New Tab" }));

    await expectFolderTabOpen(api);
    await waitFor(() =>
      expect(screen.queryByRole("menu", { name: "Selection actions" })).not.toBeInTheDocument(),
    );
  });
});

async function expectFolderTabOpen(api: Window["bucky"]): Promise<void> {
  await waitFor(() =>
    expect(
      vi
        .mocked(api.updateTab)
        .mock.calls.some(
          ([tab]) =>
            tab.id !== tabId &&
            tab.bucket === "example-backups" &&
            tab.prefix === "configs/" &&
            tab.filterText === "" &&
            tab.selectedKeys.length === 0 &&
            tab.selectedRowIds?.length === 0 &&
            tab.loaded === false &&
            tab.historyBack?.length === 0 &&
            tab.historyForward?.length === 0,
        ),
    ).toBe(true),
  );
  await waitFor(() =>
    expect(api.listPrefix).toHaveBeenLastCalledWith(
      expect.objectContaining({
        bucket: "example-backups",
        prefix: "configs/",
      }),
    ),
  );
}
