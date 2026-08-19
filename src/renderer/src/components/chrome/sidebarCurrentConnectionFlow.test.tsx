/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { installAppTestHooks, makeState, renderWithMockApi } from "../../test/appTestHarness.js";

describe("current sidebar connection flow", () => {
  installAppTestHooks();

  it("preserves the complete browse location for pointer, Space, and Enter activation", async () => {
    const { api } = await renderWithMockApi({
      appState: makeState({
        filterText: "manifest",
        historyBack: [{ bucket: "example-backups", prefix: "" }],
        historyForward: [{ bucket: "example-backups", prefix: "reports/" }],
        prefix: "archive/",
        selectedKeys: ["archive/manifest.json"],
        selectedRowIds: ["object:archive/manifest.json"],
      }),
    });
    const user = userEvent.setup();

    await screen.findByText("manifest.json");
    const currentConnection = screen.getByRole("button", { name: "Select connection AWS" });
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.listBuckets).mockClear();

    currentConnection.focus();
    await user.keyboard(" ");
    await user.keyboard("{Enter}");
    await user.click(currentConnection);

    expect(api.updateTab).not.toHaveBeenCalled();
    expect(api.listBuckets).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
    expect(screen.getByLabelText("Filter loaded rows")).toHaveValue("manifest");
    expect(screen.getByText("manifest.json")).toBeInTheDocument();
    expect(currentConnection).toHaveAttribute("aria-current", "page");
    expect(currentConnection).toHaveFocus();
  });
});
