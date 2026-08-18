/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  connectionId,
  installAppTestHooks,
  nextTick,
  renderWithMockApi,
} from "../../test/appTestHarness.js";

describe("connection removal last connection flow", () => {
  installAppTestHooks();

  it("clears the active shell when removing the last connection", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();

    await user.click(screen.getByRole("button", { name: "Edit active connection" }));
    await user.click(screen.getByRole("button", { name: "Remove connection" }));
    await user.click(screen.getByRole("button", { name: "Confirm remove connection" }));

    await waitFor(() => expect(api.removeConnection).toHaveBeenCalledWith(connectionId));
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          connectionId: undefined,
          bucket: undefined,
          prefix: "",
          filterText: "",
          selectedKeys: [],
          selectedRowIds: [],
        }),
      ),
    );
    expect(screen.queryByLabelText("Select connection AWS")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Connection count: 0")).toHaveTextContent("0");
    expect(
      await screen.findByRole("region", { name: "Connect your first storage account" }),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole("alertdialog", { name: "Remove “AWS”?" })).toBeNull(),
    );
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Create connection" })).toHaveFocus(),
    );
    expect(screen.queryByText("manifest.json")).not.toBeInTheDocument();
  });

  it("clears stale rows when last-connection cleanup persistence fails", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.updateTab).mockRejectedValueOnce(new Error("State store unavailable."));
    process.on("unhandledRejection", onUnhandled);
    try {
      await user.click(screen.getByRole("button", { name: "Edit active connection" }));
      await user.click(screen.getByRole("button", { name: "Remove connection" }));
      await user.click(screen.getByRole("button", { name: "Confirm remove connection" }));

      await waitFor(() => expect(api.removeConnection).toHaveBeenCalledWith(connectionId));
      await waitFor(() =>
        expect(
          screen.getAllByText("Connection removal cleanup failed: State store unavailable.").length,
        ).toBeGreaterThan(0),
      );
      expect(screen.queryByLabelText("Select connection AWS")).not.toBeInTheDocument();
      expect(screen.getByLabelText("Connection count: 0")).toHaveTextContent("0");
      expect(screen.queryByText("manifest.json")).not.toBeInTheDocument();
      expect(screen.queryByRole("alertdialog", { name: "Remove “AWS”?" })).toBeNull();
      expect(screen.queryByRole("button", { name: "Retry refresh" })).not.toBeInTheDocument();
      await waitFor(() =>
        expect(screen.getByRole("button", { name: "Create connection" })).toHaveFocus(),
      );
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });
});
