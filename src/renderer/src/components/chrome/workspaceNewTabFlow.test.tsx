/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  getObjectTableScrollElement,
  installAppTestHooks,
  nextTick,
  renderWithMockApi,
} from "../../test/appTestHarness.js";

describe("workspace new tab flow", () => {
  installAppTestHooks();

  it("opens a new tab without showing stale rows from the previous tab", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();

    await screen.findByText("manifest.json");
    expect(screen.getByLabelText("Open bucket example-backups")).toBeInTheDocument();

    await user.click(screen.getByLabelText("New tab"));

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          prefix: "",
          selectedKeys: [],
          loaded: false,
          historyBack: [],
          historyForward: [],
        }),
      ),
    );
    const newTab = vi.mocked(api.updateTab).mock.lastCall?.[0];
    expect(newTab).not.toHaveProperty("connectionId");
    expect(newTab).not.toHaveProperty("bucket");
    const objectList = screen.getByLabelText("Object list");
    expect(within(objectList).queryByText("manifest.json")).not.toBeInTheDocument();
    expect(
      within(getObjectTableScrollElement(objectList)).getByText("Choose a connection."),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText("Open bucket example-backups")).not.toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Activate tab New tab" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("");
    expect(screen.getByLabelText("Back")).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByLabelText("Forward")).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByLabelText("Up")).toHaveAttribute("aria-disabled", "true");
  });

  it("surfaces failed new tab creation without unhandled rejection", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();

    expect(await screen.findByText("manifest.json")).toBeInTheDocument();
    vi.mocked(api.updateTab).mockRejectedValueOnce(new Error("State store unavailable."));
    process.on("unhandledRejection", onUnhandled);
    try {
      await user.click(screen.getByLabelText("New tab"));

      await waitFor(() =>
        expect(api.updateTab).toHaveBeenLastCalledWith(
          expect.objectContaining({
            prefix: "",
            selectedKeys: [],
            loaded: false,
            historyBack: [],
            historyForward: [],
          }),
        ),
      );
      expect(
        screen.getAllByText("New tab failed: State store unavailable.").length,
      ).toBeGreaterThan(0);
      expect(screen.getByText("manifest.json")).toBeInTheDocument();
      expect(screen.getByLabelText("Open bucket example-backups")).toBeInTheDocument();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });
});
