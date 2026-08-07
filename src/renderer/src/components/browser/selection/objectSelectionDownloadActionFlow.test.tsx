/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  connectionId,
  installAppTestHooks,
  renderWithMockApi,
} from "../../../test/appTestHarness.js";

describe("object selection download action flow", () => {
  installAppTestHooks();

  it("starts downloads and opens download options from the row context menu", async () => {
    const { api } = await renderWithMockApi({
      config: { defaultDownloadDirectory: "/tmp/default-downloads" },
    });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();
    const objectList = screen.getByLabelText("Object list");
    const manifestRow = () => within(objectList).getByText("manifest.json");

    fireEvent.contextMenu(manifestRow(), { clientX: 140, clientY: 150 });

    let menu = await screen.findByRole("menu", { name: "Selection actions" });
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({ selectedKeys: ["manifest.json"] }),
      ),
    );
    await user.click(within(menu).getByRole("menuitem", { name: "Download" }));

    await waitFor(() =>
      expect(api.localPathExists).toHaveBeenCalledWith("/tmp/default-downloads/manifest.json"),
    );
    await waitFor(() =>
      expect(api.startDownload).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        keys: ["manifest.json"],
        prefixes: [],
        destination: "/tmp/default-downloads",
        destinationKind: "directory",
        conflictPolicy: "ask",
      }),
    );
    await waitFor(() =>
      expect(screen.queryByRole("menu", { name: "Selection actions" })).not.toBeInTheDocument(),
    );

    vi.mocked(api.localPathExists).mockClear();
    vi.mocked(api.startDownload).mockClear();

    fireEvent.contextMenu(manifestRow(), { clientX: 140, clientY: 150 });

    menu = await screen.findByRole("menu", { name: "Selection actions" });
    await user.click(within(menu).getByRole("menuitem", { name: "Download Options" }));

    expect(await screen.findByLabelText("Download destination")).toHaveValue(
      "/tmp/default-downloads",
    );
    expect(screen.getByLabelText("Local conflict policy")).toHaveValue("rename");
    expect(api.localPathExists).not.toHaveBeenCalled();
    expect(api.startDownload).not.toHaveBeenCalled();
  });
});
