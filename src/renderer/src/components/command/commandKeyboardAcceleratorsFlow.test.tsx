/* @vitest-environment jsdom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  connectionId,
  installAppTestHooks,
  renderWithMockApi,
  selectManifest,
  tabId,
} from "../../test/appTestHarness.js";

describe("command keyboard accelerators flow", () => {
  installAppTestHooks();

  it("routes standard keyboard accelerators for path, refresh, copy, inspector, and download", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText");
    await selectManifest(user);

    await user.keyboard("{Control>}c{/Control}");
    expect(writeText).toHaveBeenLastCalledWith("manifest.json");

    await user.keyboard("{Control>}{Shift>}c{/Shift}{/Control}");
    expect(writeText).toHaveBeenLastCalledWith("s3://example-backups/manifest.json");

    await user.keyboard("{Control>}l{/Control}");
    expect(screen.getByLabelText("Path or S3 URI")).toHaveFocus();

    const objectList = screen.getByLabelText("Object list");
    objectList.focus();
    await user.keyboard("{Control>}f{/Control}");
    expect(screen.getByLabelText("Toolbar filter loaded rows")).toHaveFocus();

    await user.click(document.body);
    await user.keyboard("{Control>}i{/Control}");
    expect(api.setLayout).toHaveBeenLastCalledWith(
      expect.objectContaining({ inspectorOpen: false }),
    );

    await user.keyboard("{Control>}d{/Control}");
    expect(await screen.findByLabelText("Download destination")).toBeInTheDocument();

    vi.mocked(api.listPrefix).mockClear();
    await user.keyboard("{Control>}r{/Control}");

    await waitFor(() =>
      expect(api.listPrefix).toHaveBeenCalledWith(
        expect.objectContaining({
          connectionId,
          bucket: "example-backups",
          prefix: "",
        }),
      ),
    );
  });

  it("routes Meta keyboard accelerators for path focus and selection copy", async () => {
    await renderWithMockApi();
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText");
    await selectManifest(user);

    await user.keyboard("{Meta>}c{/Meta}");
    expect(writeText).toHaveBeenLastCalledWith("manifest.json");

    await user.keyboard("{Meta>}{Shift>}c{/Shift}{/Meta}");
    expect(writeText).toHaveBeenLastCalledWith("s3://example-backups/manifest.json");

    await user.keyboard("{Meta>}l{/Meta}");
    expect(screen.getByLabelText("Path or S3 URI")).toHaveFocus();
  });

  it("routes Meta keyboard accelerators for refresh, inspector, download, select all, and close", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("manifest.json");

    vi.mocked(api.updateTab).mockClear();
    await user.keyboard("{Meta>}a{/Meta}");
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenCalledWith(
        expect.objectContaining({
          selectedKeys: ["configs/", "manifest.json", "README.md"],
          selectedRowIds: ["prefix:configs/", "object:manifest.json", "object:README.md"],
        }),
      ),
    );

    await user.keyboard("{Meta>}d{/Meta}");
    expect(await screen.findByLabelText("Download destination")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    await waitFor(() =>
      expect(screen.queryByLabelText("Download destination")).not.toBeInTheDocument(),
    );

    vi.mocked(api.listPrefix).mockClear();
    await user.keyboard("{Meta>}r{/Meta}");
    await waitFor(() =>
      expect(api.listPrefix).toHaveBeenCalledWith(
        expect.objectContaining({
          connectionId,
          bucket: "example-backups",
          prefix: "",
        }),
      ),
    );

    await user.click(document.body);
    await user.keyboard("{Meta>}i{/Meta}");
    expect(api.setLayout).toHaveBeenLastCalledWith(
      expect.objectContaining({ inspectorOpen: false }),
    );

    await user.keyboard("{Meta>}w{/Meta}");
    await waitFor(() => expect(api.closeTab).toHaveBeenCalledWith(tabId));
  });

  it("does not hijack text-editing shortcuts inside editable controls", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText");

    await selectManifest(user);
    const filterInput = screen.getByLabelText("Toolbar filter loaded rows");
    await user.type(filterInput, "manifest");
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.setLayout).mockClear();
    vi.mocked(api.startDownload).mockClear();
    vi.mocked(api.closeTab).mockClear();

    fireEvent.keyDown(filterInput, { key: "c", ctrlKey: true });
    fireEvent.keyDown(filterInput, { key: "a", ctrlKey: true });
    fireEvent.keyDown(filterInput, { key: "i", ctrlKey: true });
    fireEvent.keyDown(filterInput, { key: "d", ctrlKey: true });
    fireEvent.keyDown(filterInput, { key: "w", ctrlKey: true });
    fireEvent.keyDown(filterInput, { key: "Delete" });
    fireEvent.keyDown(filterInput, { key: "F2" });

    expect(writeText).not.toHaveBeenCalled();
    expect(api.updateTab).not.toHaveBeenCalledWith(
      expect.objectContaining({
        selectedKeys: expect.arrayContaining(["configs/", "manifest.json", "README.md"]),
      }),
    );
    expect(api.setLayout).not.toHaveBeenCalled();
    expect(api.startDownload).not.toHaveBeenCalled();
    expect(api.closeTab).not.toHaveBeenCalled();
    expect(api.startDelete).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog", { name: "Delete dialog" })).not.toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Rename / Move dialog" })).not.toBeInTheDocument();
    expect(filterInput).toHaveFocus();
  });
});
