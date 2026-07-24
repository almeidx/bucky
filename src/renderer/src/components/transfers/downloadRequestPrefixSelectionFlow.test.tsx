/* @vitest-environment jsdom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { connectionId, installAppTestHooks, renderWithMockApi } from "../../test/appTestHarness.js";

describe("download request prefix selection flow", () => {
  installAppTestHooks();

  it("selects all loaded rows and starts batch downloads with prefixes", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();
    screen.getByLabelText("Object list").focus();

    await user.keyboard("{Control>}a{/Control}");

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          selectedKeys: ["configs/", "manifest.json", "README.md"],
        }),
      ),
    );
    await user.click(screen.getByLabelText("Download"));
    expect(
      await screen.findByText(/the total is still being discovered until enumeration finishes/u),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText("Choose exact download file")).not.toBeInTheDocument();
    await user.click(await screen.findByLabelText("Choose download destination"));
    await user.click(screen.getByLabelText("Start download"));

    await waitFor(() =>
      expect(api.startDownload).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        keys: ["manifest.json", "README.md"],
        prefixes: ["configs/"],
        destination: "/tmp/bucky-downloads",
        destinationKind: "directory",
        conflictPolicy: "rename",
      }),
    );
    expect(api.chooseSavePath).not.toHaveBeenCalled();
  });
});
